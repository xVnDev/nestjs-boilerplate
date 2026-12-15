import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { openApiResponseExamples } from '../src/common/openapi/examples.js';
import { setupOpenApi } from '../src/common/setup/index.js';
import {
  closeTestApp,
  createTestApp,
  isDbE2eEnabled,
  type TestAppContext,
} from './helpers/app.factory.js';

interface SchemaDoc {
  $ref?: string;
  type?: string;
  properties?: Record<string, unknown>;
  required?: string[];
  example?: unknown;
}

interface ResponseDoc {
  content?: Record<string, { schema?: SchemaDoc; example?: unknown }>;
  headers?: Record<string, unknown>;
}

interface OperationDoc {
  parameters?: unknown[];
  requestBody?: unknown;
  responses: Record<string, ResponseDoc>;
}

interface OpenApiDoc {
  openapi: string;
  info: { title: string; version: string; description?: string };
  security?: Record<string, string[]>[];
  paths: Record<string, Record<string, OperationDoc | undefined>>;
  components?: {
    schemas?: Record<string, SchemaDoc>;
    securitySchemes?: Record<string, unknown>;
  };
}

const audiences = [
  ['admin', 'Admin API'],
  ['user', 'User API'],
] as const;

/** Text and examples are prose that changes without changing the contract. */
const volatile = new Set(['description', 'example', 'examples']);

function stable(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stable);
  }

  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([key]) => !volatile.has(key))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, child]) => [key, stable(child)]),
    );
  }

  return value;
}

/** The parts of the document that do not depend on the conditional auth stack. */
function core(doc: OpenApiDoc): Record<string, unknown> {
  const schemas = doc.components?.schemas ?? {};
  const schemes = stable(doc.components?.securitySchemes) as Record<
    string,
    Record<string, unknown>
  >;

  // The cookie name is environment-dependent; the assertion above pins it.
  delete schemes.cookie?.name;

  return {
    openapi: doc.openapi,
    info: { title: doc.info.title, version: doc.info.version },
    security: doc.security,
    securitySchemes: schemes,
    schemas: Object.fromEntries(
      ['ApiError', 'ApiErrorDetail'].map((name) => [
        name,
        stable(schemas[name]),
      ]),
    ),
  };
}

const errorStatuses = ['400', '401', '403', '404', '409', '429', '503'];

function errorResponses(doc: OpenApiDoc): ResponseDoc[] {
  const responses: ResponseDoc[] = [];

  for (const operations of Object.values(doc.paths)) {
    for (const operation of Object.values(operations)) {
      for (const status of errorStatuses) {
        const response = operation?.responses[status];

        if (response) {
          responses.push(response);
        }
      }
    }
  }

  return responses;
}

async function fetchDocuments(
  app: INestApplication,
): Promise<Record<string, OpenApiDoc>> {
  const documents: Record<string, OpenApiDoc> = {};

  for (const [audience] of audiences) {
    const response = await request(app.getHttpServer())
      .get(`/api/docs/${audience}-json`)
      .expect(200)
      .expect('Content-Type', /json/);

    documents[audience] = response.body as OpenApiDoc;
  }

  return documents;
}

describe('OpenAPI documents (e2e)', () => {
  let app: INestApplication;
  const documents: Record<string, OpenApiDoc> = {};

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    // Same wiring as `main.ts`: the references are mounted before routes are
    // registered. The auth stack is skipped without a database, so this part
    // of the suite only checks the document parts that always exist.
    app = moduleFixture.createNestApplication();
    setupOpenApi(app);
    await app.init();

    Object.assign(documents, await fetchDocuments(app));
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(audiences)(
    'serves the %s JSON document over HTTP',
    (audience, title) => {
      const doc = documents[audience];

      expect(doc.openapi).toBe('3.1.0');
      expect(doc.info).toMatchObject({ title, version: '1.0.0' });
    },
  );

  it.each(audiences)('serves the %s Scalar reference', async (audience) => {
    const response = await request(app.getHttpServer())
      .get(`/api/docs/${audience}`)
      .expect(200)
      .expect('Content-Type', /html/);

    expect(response.text).toContain('Scalar');
    expect(response.text).toContain(`/api/docs/${audience}-json`);
  });

  it.each(audiences)(
    'offers the cookie and bearer schemes for %s',
    (audience) => {
      expect(documents[audience].components?.securitySchemes).toMatchObject({
        cookie: {
          type: 'apiKey',
          in: 'cookie',
          name: expect.stringMatching(/^(__Host-)?sid$/),
        },
        bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      });
      expect(documents[audience].security).toEqual([
        { cookie: [] },
        { bearer: [] },
      ]);
    },
  );

  it.each(audiences)('documents the ApiError envelope for %s', (audience) => {
    const apiError = documents[audience].components?.schemas?.ApiError;

    expect(apiError).toMatchObject({ type: 'object' });
    expect(apiError?.required).toHaveLength(4);
    expect(apiError?.required).toEqual(
      expect.arrayContaining([
        'statusCode',
        'errorCode',
        'message',
        'requestId',
      ]),
    );
    expect(Object.keys(apiError?.properties ?? {})).toEqual(
      expect.arrayContaining([
        'statusCode',
        'errorCode',
        'message',
        'details',
        'requestId',
      ]),
    );
    expect(apiError?.example).toEqual(openApiResponseExamples.validationError);
    expect(
      documents[audience].components?.schemas?.ApiErrorDetail,
    ).toBeDefined();
  });

  it('keeps the served schema and security contract stable', () => {
    const admin = core(documents.admin);

    expect(admin).toMatchSnapshot();
    expect(core(documents.user)).toEqual({
      ...admin,
      info: { title: 'User API', version: '1.0.0' },
    });
  });
});

describe.skipIf(!isDbE2eEnabled())('OpenAPI routes (e2e)', () => {
  let ctx: TestAppContext;
  const documents: Record<string, OpenApiDoc> = {};

  beforeAll(async () => {
    ctx = await createTestApp({ setupOpenApi: true });
    Object.assign(documents, await fetchDocuments(ctx.app));
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  it.each(audiences)('documents the auth routes for %s', (audience) => {
    const doc = documents[audience];

    expect(Object.keys(doc.paths).length).toBeGreaterThan(0);
    expect(doc.paths).toHaveProperty('/auth/sign-in');
    expect(doc.paths).toHaveProperty('/users');
  });

  it.each(audiences)(
    'sends every documented %s error response through ApiError',
    (audience) => {
      const responses = errorResponses(documents[audience]);

      expect(responses.length).toBeGreaterThan(0);
      for (const response of responses) {
        expect(response.content?.['application/json']?.schema).toEqual({
          $ref: '#/components/schemas/ApiError',
        });
      }
    },
  );

  it('gives both audiences the same routes with different titles', () => {
    const paths = (doc: OpenApiDoc): Record<string, unknown> =>
      Object.fromEntries(
        Object.entries(doc.paths)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([path, operations]) => [path, Object.keys(operations).sort()]),
      );

    expect(paths(documents.user)).toEqual(paths(documents.admin));
    expect(documents.user.info.title).toBe('User API');
    expect(documents.admin.info.title).toBe('Admin API');
  });
});
