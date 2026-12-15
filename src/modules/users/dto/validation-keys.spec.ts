import type { JsonI18nLoader } from '@nestjs/i18n';
import type { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { I18nContext, I18nModule } from '@nestjs/i18n';
import { LocalizedZodValidationPipe } from '../../../common/pipes/localized-zod-validation.pipe.js';
import { i18nOptions } from '../../../config/i18n.config.js';
import { UpdateEmailDto } from './update-email.dto.js';
import { UpdateRolesDto } from './update-roles.dto.js';
import { ListUsersQueryDto } from './list-users-query.dto.js';

const email = 'user@example.com';
const password = 'correct horse battery staple';

/** One refused body and the details the pipe must answer with. */
interface Refusal {
  readonly name: string;
  readonly dto: Type<unknown>;
  readonly body: unknown;
  readonly details: readonly {
    readonly field: string;
    readonly code: string;
  }[];
  /** Where the value comes from: a body by default, a query string for pages. */
  readonly type?: 'body' | 'query';
}

const refusals: readonly Refusal[] = [
  {
    name: 'a malformed email',
    dto: UpdateEmailDto,
    body: { email: 'not-an-email', currentPassword: password },
    details: [{ field: 'email', code: 'validation.email.invalid' }],
  },
  {
    name: 'a long email',
    dto: UpdateEmailDto,
    body: {
      email: `${'a'.repeat(310)}@example.com`,
      currentPassword: password,
    },
    details: [{ field: 'email', code: 'validation.too_big.string' }],
  },
  {
    name: 'a missing email',
    dto: UpdateEmailDto,
    body: { currentPassword: password },
    details: [{ field: 'email', code: 'validation.invalid_type' }],
  },
  {
    name: 'a missing current password',
    dto: UpdateEmailDto,
    body: { email },
    details: [{ field: 'currentPassword', code: 'validation.invalid_type' }],
  },
  {
    name: 'a blank current password',
    dto: UpdateEmailDto,
    body: { email, currentPassword: '' },
    details: [
      { field: 'currentPassword', code: 'validation.too_small.string' },
    ],
  },
  {
    name: 'a long current password',
    dto: UpdateEmailDto,
    body: { email, currentPassword: 'a'.repeat(129) },
    details: [{ field: 'currentPassword', code: 'validation.too_big.string' }],
  },
  {
    name: 'no roles',
    dto: UpdateRolesDto,
    body: { roles: [] },
    details: [{ field: 'roles', code: 'validation.too_small.array' }],
  },
  {
    name: 'a missing role list',
    dto: UpdateRolesDto,
    body: {},
    details: [{ field: 'roles', code: 'validation.invalid_type' }],
  },
  {
    name: 'an unknown role',
    dto: UpdateRolesDto,
    body: { roles: ['customer', 'owner'] },
    details: [{ field: 'roles.1', code: 'validation.invalid_value' }],
  },
  {
    name: 'more roles than exist',
    dto: UpdateRolesDto,
    body: { roles: ['customer', 'customer', 'staff', 'admin'] },
    details: [{ field: 'roles', code: 'validation.too_big.array' }],
  },
  {
    name: 'a field the email route does not accept',
    dto: UpdateEmailDto,
    body: { email, currentPassword: password, roles: ['admin'] },
    details: [{ field: '$', code: 'validation.unrecognized_keys' }],
  },
  {
    name: 'a field the roles route does not accept',
    dto: UpdateRolesDto,
    body: { roles: ['staff'], email },
    details: [{ field: '$', code: 'validation.unrecognized_keys' }],
  },
  {
    name: 'a page size of zero',
    dto: ListUsersQueryDto,
    type: 'query',
    body: { limit: '0' },
    details: [{ field: 'limit', code: 'validation.too_small.number' }],
  },
  {
    name: 'a page size above the cap',
    dto: ListUsersQueryDto,
    type: 'query',
    body: { limit: '101' },
    details: [{ field: 'limit', code: 'validation.too_big.number' }],
  },
  {
    name: 'a page size that is not a number',
    dto: ListUsersQueryDto,
    type: 'query',
    body: { limit: 'many' },
    details: [{ field: 'limit', code: 'validation.invalid_type' }],
  },
  {
    name: 'a long cursor',
    dto: ListUsersQueryDto,
    type: 'query',
    body: { cursor: 'a'.repeat(513) },
    details: [{ field: 'cursor', code: 'validation.too_big.string' }],
  },
  {
    name: 'a query parameter the listing does not accept',
    dto: ListUsersQueryDto,
    type: 'query',
    body: { page: '2' },
    details: [{ field: '$', code: 'validation.unrecognized_keys' }],
  },
];

const errorBody = (
  error: unknown,
): {
  message: string;
  details: { field: string; code: string; params?: Record<string, unknown> }[];
} =>
  (error as { getResponse: () => unknown }).getResponse() as {
    message: string;
    details: {
      field: string;
      code: string;
      params?: Record<string, unknown>;
    }[];
  };

async function refusal(
  pipe: LocalizedZodValidationPipe,
  dto: Type<unknown>,
  body: unknown,
  type: 'body' | 'query' = 'body',
): Promise<ReturnType<typeof errorBody>> {
  try {
    await pipe.transform(body, { type, metatype: dto });
  } catch (error) {
    return errorBody(error);
  }

  throw new Error(`expected ${dto.name} to refuse the body`);
}

/** The value at a dot-separated path of a catalog, if it is a string. */
function catalogMessage(catalog: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, segment) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[segment]
          : undefined,
      catalog,
    );
}

describe('users DTO validation keys', () => {
  let pipe: LocalizedZodValidationPipe;
  let context: I18nContext;
  let catalogs: Record<string, Record<string, unknown>>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [I18nModule.forRoot(i18nOptions())],
      providers: [LocalizedZodValidationPipe],
    }).compile();

    pipe = moduleRef.get(LocalizedZodValidationPipe);
    context = moduleRef.get(I18nContext);
    catalogs = (await (
      i18nOptions().loader as JsonI18nLoader
    ).load()) as Record<string, Record<string, unknown>>;
  });

  it.each(refusals)(
    'answers a translated envelope for $name',
    async ({ dto, body, details, type }) => {
      const response = await context.run('vi', () =>
        refusal(pipe, dto, body, type),
      );

      expect(response.message).toBe('Yêu cầu không hợp lệ');
      expect(
        response.details.map(({ field, code }) => ({ field, code })),
      ).toEqual(details);
    },
  );

  it('carries the bounds of a refused list', async () => {
    const response = await context.run('vi', () =>
      refusal(pipe, UpdateRolesDto, { roles: [] }),
    );

    expect(response.details[0].params).toMatchObject({
      minimum: 1,
      inclusive: true,
    });
  });

  it('keeps every catalog key it names in all three locales', () => {
    const keys = new Set(
      refusals.flatMap(({ details }) => details.map(({ code }) => code)),
    );

    for (const key of [...keys, 'validation.failed']) {
      const path = key.slice('validation.'.length);
      for (const locale of ['en', 'pl', 'vi']) {
        expect(
          catalogMessage(catalogs[locale].validation, path),
          `${locale}: ${key}`,
        ).toBeTypeOf('string');
      }
    }
  });
});
