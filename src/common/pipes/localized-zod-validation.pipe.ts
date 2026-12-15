import {
  BadRequestException,
  HttpStatus,
  Injectable,
  type ArgumentMetadata,
} from '@nestjs/common';
import { I18nService, I18nStandardSchemaValidationPipe } from '@nestjs/i18n';
import { ErrorCode } from '../constants/error-codes.js';

/** The catalog namespace validation messages live in. */
const VALIDATION_NAMESPACE = 'validation';

/** The key of the message every invalid request answers with. */
const VALIDATION_FAILED_KEY = `${VALIDATION_NAMESPACE}.failed`;

/** The prefix `i18nIssueMessage()` writes before the key it carries. */
const ISSUE_KEY_PREFIX = '$i18n:';

/**
 * The issue fields copied into a detail's `params`, so a client can fill a
 * message in. The rejected input is never copied: it may be a password.
 */
const ISSUE_PARAMS = [
  'expected',
  'received',
  'minimum',
  'maximum',
  'inclusive',
] as const;

/** A schema this pipe can validate against: anything Standard Schema. */
type Schema = NonNullable<ArgumentMetadata['schema']>;

/** One issue of a failed validation. */
type ValidationIssue = Extract<
  Awaited<ReturnType<Schema['~standard']['validate']>>,
  { readonly issues: unknown }
>['issues'][number];

type ValidationParam = string | number | boolean;

type ValidationParams = Record<string, ValidationParam>;

/** One refused field, shaped for the `ApiError` envelope. */
interface ValidationDetail {
  field: string;
  code: string;
  params?: ValidationParams;
}

/**
 * The key and interpolation values an `i18nIssueMessage()` carries.
 */
interface ExplicitIssueKey {
  key: string;
  params?: ValidationParams;
}

/**
 * Validates `@Body()` and other parameters against a Standard Schema and
 * answers a translated, stable `ApiError` envelope when a value is refused.
 *
 * The pipe reads the schema from `@Body({ schema })` when a handler names one,
 * and otherwise from the `schema` of a `createZodDto()` class, so the DTO
 * classes this app already uses need no changes. Parameters without a schema,
 * such as `@Param('id') id: string`, pass through.
 *
 * The envelope names the catalog key of every refused field instead of the
 * schema's sentence: the client matches on `code` and `params`, and the
 * summary comes from `validation.failed` in the locale of the request. That is
 * why the pipe keeps the issues untranslated while it builds the body; the
 * keys are the part a client can act on. The base pipe's translation is not
 * used here for the same reason, and the request id is added by the exception
 * filter that owns the envelope.
 *
 * @see https://docs.nestjs.com/application/i18n#with-zod
 */
@Injectable()
export class LocalizedZodValidationPipe extends I18nStandardSchemaValidationPipe {
  constructor(private readonly i18n: I18nService) {
    super();
    this.exceptionFactory = (issues) => this.badRequest(issues);
  }

  override async transform<T = any>(
    value: T,
    metadata: ArgumentMetadata,
  ): Promise<T> {
    const schema = resolveSchema(metadata);
    if (!schema || !this.toValidate(metadata)) {
      return value;
    }

    this.stripProtoKeys(value);
    // A body-less request reaches the handler as `undefined`; for an object
    // schema it means "no fields", which is what a DTO with only optional
    // fields expects. A JSON `null` stays a value and is still refused.
    const input = metadata.type === 'body' && value === undefined ? {} : value;
    const result = await schema['~standard'].validate(
      input,
      this.validateOptions,
    );
    if (result.issues) {
      throw this.exceptionFactory(result.issues);
    }

    return this.isTransformEnabled ? (result.value as T) : (input as T);
  }

  /** The body every refused request answers with. */
  private badRequest(issues: readonly ValidationIssue[]): BadRequestException {
    return new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      errorCode: ErrorCode.validationFailed,
      message: this.i18n.t(VALIDATION_FAILED_KEY),
      details: issues.map((issue) => this.detail(issue)),
    });
  }

  /** One detail: the field's path, its message key and its values. */
  private detail(issue: ValidationIssue): ValidationDetail {
    const explicit = explicitIssueKey(issue.message);
    const params = issueParams(issue, explicit?.params);

    return {
      field: issuePath(issue),
      code: explicit?.key ?? this.implicitCode(issue),
      ...(params ? { params } : {}),
    };
  }

  /**
   * The key of an issue that names none: a plain key used as the message, or
   * the most specific issue-code key the catalogs hold (`validation.too_small`
   * and friends). Without either, the least specific key still names the
   * library's rule.
   */
  private implicitCode(issue: ValidationIssue): string {
    if (this.i18n.exists(issue.message)) {
      return issue.message;
    }

    const candidates = issueCandidates(issue);

    return (
      candidates.find((key) => this.i18n.exists(key)) ??
      candidates[candidates.length - 1]
    );
  }
}

/** The schema a parameter carries, from the decorator or from its DTO class. */
function resolveSchema(metadata: ArgumentMetadata): Schema | undefined {
  if (metadata.schema) {
    return metadata.schema;
  }

  const metatype = metadata.metatype as
    { readonly isZodDto?: boolean; readonly schema?: unknown } | undefined;

  return metatype?.isZodDto === true && isSchema(metatype.schema)
    ? metatype.schema
    : undefined;
}

function isSchema(value: unknown): value is Schema {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Partial<Schema>)['~standard']?.validate === 'function'
  );
}

/** `$` for the whole value, `profile.city` for a field inside it. */
function issuePath(issue: ValidationIssue): string {
  return (
    (issue.path ?? [])
      .map((segment) =>
        typeof segment === 'object' && segment !== null
          ? String(segment.key)
          : String(segment),
      )
      .join('.') || '$'
  );
}

/**
 * The catalog keys an issue without an explicit message can resolve to, most
 * specific first: `<code>.<format>`, `<code>.<origin>`, then `<code>`.
 */
function issueCandidates(issue: ValidationIssue): string[] {
  const rawCode = field(issue, 'code') ?? field(issue, 'type');
  const code = typeof rawCode === 'string' ? rawCode : 'invalid';
  const keys: string[] = [];
  const format = field(issue, 'format');
  if (typeof format === 'string') {
    keys.push(`${code}.${format}`);
  }
  const origin = field(issue, 'origin');
  if (typeof origin === 'string') {
    keys.push(`${code}.${origin}`);
  }
  keys.push(code);

  return keys.map((key) => `${VALIDATION_NAMESPACE}.${key}`);
}

/** The key and values of a message made by `i18nIssueMessage()`. */
function explicitIssueKey(message: string): ExplicitIssueKey | undefined {
  if (!message.startsWith(ISSUE_KEY_PREFIX)) {
    return undefined;
  }

  const body = message.slice(ISSUE_KEY_PREFIX.length);
  const bar = body.indexOf('|');
  if (bar === -1) {
    return { key: body };
  }

  const key = body.slice(0, bar);
  const params = parseParams(body.slice(bar + 1));

  return params ? { key, params } : { key };
}

/** The object `i18nIssueMessage()` encoded after the key, when it parses. */
function parseParams(json: string): ValidationParams | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return undefined;
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return undefined;
  }

  const params: ValidationParams = {};
  for (const [name, value] of Object.entries(parsed)) {
    if (isParam(value)) {
      params[name] = value;
    }
  }

  return params;
}

/**
 * The explicit values of an issue, plus the fields a message can interpolate.
 * Built-in fields win over explicit values of the same name, because they
 * describe what the library actually checked.
 */
function issueParams(
  issue: ValidationIssue,
  explicit?: ValidationParams,
): ValidationParams | undefined {
  const params: ValidationParams = { ...explicit };
  for (const name of ISSUE_PARAMS) {
    const value = field(issue, name);
    if (isParam(value)) {
      params[name] = value;
    }
  }

  return Object.keys(params).length > 0 ? params : undefined;
}

function isParam(value: unknown): value is ValidationParam {
  return (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

function field(issue: ValidationIssue, name: string): unknown {
  return (issue as unknown as Record<string, unknown>)[name];
}
