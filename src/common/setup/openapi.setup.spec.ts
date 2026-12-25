import {
  EmailVerificationService,
  MfaService,
  PasskeyService,
  SessionService,
  SignInService,
  TokenService,
} from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { I18nContext } from '@nestjs/i18n';
import { Test, type TestingModule } from '@nestjs/testing';
import { createZodDto } from 'nestjs-zod';
import request from 'supertest';
import { z } from 'zod';
import { openApiResponseExamples } from '../../common/openapi/examples.js';
import { openApiDocument, type OpenApiUi } from '../../config/index.js';
import { AuthController } from '../../modules/auth/controllers/auth.controller.js';
import { AccountMailService } from '../../modules/auth/services/account-mail.service.js';
import { ApiKeysRepository } from '../../modules/auth/services/api-keys.repository.js';
import { CredentialsService } from '../../modules/auth/services/credentials.service.js';
import { LoginAttemptsService } from '../../modules/auth/services/login-attempts.service.js';
import { SecurityEventsService } from '../../modules/auth/services/security-events.service.js';
import { SecurityNotificationsService } from '../../modules/auth/services/security-notifications.service.js';
import { MeController } from '../../modules/users/controllers/me.controller.js';
import { UsersController } from '../../modules/users/controllers/users.controller.js';
import { UsersRepository } from '../../modules/users/users.repository.js';
import { createOpenApiDocument, setupOpenApi } from './openapi.setup.js';

@Controller('admin/example')
class AdminExampleController {
  @Get()
  findAll(): string[] {
    return [];
  }
}

@Controller('example')
class UserExampleController {
  @Get()
  findAll(): string[] {
    return [];
  }
}

@Module({ controllers: [AdminExampleController] })
class AdminExampleModule {}

@Module({ controllers: [UserExampleController] })
class UserExampleModule {}

@Module({ imports: [AdminExampleModule, UserExampleModule] })
class ExampleAppModule {}

const ExampleSchema = z.object({
  name: z.string().min(1).meta({ description: 'Example name' }),
  age: z.number().int().positive(),
});

class ExampleDto extends createZodDto(ExampleSchema) {}

@Controller('examples')
class ZodExampleController {
  @Post()
  create(@Body() body: ExampleDto): ExampleDto {
    return body;
  }
}

@Module({ controllers: [ZodExampleController] })
class ZodExampleModule {}

@Module({ imports: [ZodExampleModule] })
class ZodAppModule {}

/**
 * The documented controllers without the database-backed auth stack. The
 * decorators that build the document are what the tests check; the stubs only
 * let Nest instantiate the controllers when no database is configured.
 */
@Module({
  controllers: [AuthController, MeController, UsersController],
  providers: [
    { provide: CredentialsService, useValue: {} },
    { provide: SignInService, useValue: {} },
    { provide: MfaService, useValue: {} },
    { provide: PasskeyService, useValue: {} },
    { provide: TokenService, useValue: {} },
    { provide: SessionService, useValue: {} },
    { provide: EmailVerificationService, useValue: {} },
    { provide: AccountMailService, useValue: {} },
    { provide: LoginAttemptsService, useValue: {} },
    { provide: SecurityNotificationsService, useValue: {} },
    { provide: SecurityEventsService, useValue: {} },
    { provide: ApiKeysRepository, useValue: {} },
    { provide: UsersRepository, useValue: {} },
    { provide: EventEmitter2, useValue: {} },
    { provide: I18nContext, useValue: {} },
    { provide: ConfigService, useValue: { getOrThrow: () => 'api' } },
  ],
})
class DocumentedControllersModule {}

describe('createOpenApiDocument', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [ExampleAppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
  });

  afterEach(async () => {
    await app.close();
  });

  it('only documents the modules of the given document', () => {
    const document = createOpenApiDocument(app, {
      ...openApiDocument,
      include: [AdminExampleModule],
    });

    expect(document.info.title).toBe('API');
    expect(Object.keys(document.paths)).toEqual(['/admin/example']);
  });

  it('builds independent documents from different module sets', () => {
    const adminDocument = createOpenApiDocument(app, {
      ...openApiDocument,
      include: [AdminExampleModule],
    });
    const userDocument = createOpenApiDocument(app, {
      ...openApiDocument,
      include: [UserExampleModule],
    });

    expect(adminDocument).not.toBe(userDocument);
    expect(Object.keys(adminDocument.paths)).toEqual(['/admin/example']);
    expect(Object.keys(userDocument.paths)).toEqual(['/example']);
  });

  it('documents the shared error envelope with an example', () => {
    const document = createOpenApiDocument(app, {
      ...openApiDocument,
      include: [AdminExampleModule],
    });

    expect(document.components?.schemas?.ApiError).toMatchObject({
      type: 'object',
      example: openApiResponseExamples.validationError,
    });
  });

  it('offers the session cookie and the bearer token', () => {
    const document = createOpenApiDocument(app, {
      ...openApiDocument,
      include: [AdminExampleModule],
    });

    expect(document.components?.securitySchemes).toMatchObject({
      cookie: {
        type: 'apiKey',
        in: 'cookie',
        name: expect.stringMatching(/^(__Host-)?sid$/),
      },
      bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    });
    expect(document.security).toEqual([{ cookie: [] }, { bearer: [] }]);
  });
});

describe('nestjs-zod openapi support', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [ZodAppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
  });

  afterEach(async () => {
    await app.close();
  });

  it('documents the zod DTO and its request body', () => {
    const document = createOpenApiDocument(app, {
      ...openApiDocument,
      include: [ZodExampleModule],
    });

    expect(document.openapi).toBe('3.1.0');
    expect(document.components?.schemas?.ExampleDto).toBeDefined();
    expect(document.paths['/examples'].post?.requestBody).toBeDefined();
  });
});

describe('setupOpenApi', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [DocumentedControllersModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await setupOpenApi(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('serves the reference', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs')
      .expect(200);

    expect(response.headers['content-type']).toContain('text/html');
    expect(response.text).toContain('Scalar');
    expect(response.text).toContain('/api/docs-json');
  });

  it('serves the JSON document', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);

    expect(response.body.info.title).toBe('API');
  });

  it.each(['/api/docs/anything', '/api/docs/'])(
    'does not serve the reference outside the configured path: %s',
    async (path) => {
      await request(app.getHttpServer()).get(path).expect(404);
    },
  );
});

describe('setupOpenApi UI selection', () => {
  async function createApp(ui: OpenApiUi): Promise<INestApplication> {
    const moduleFixture = await Test.createTestingModule({
      imports: [DocumentedControllersModule],
    }).compile();
    const app = moduleFixture.createNestApplication();
    await setupOpenApi(app, { ...openApiDocument, ui });
    await app.init();
    return app;
  }

  it('mounts Swagger UI when ui is swagger', async () => {
    const app = await createApp('swagger');
    try {
      const response = await request(app.getHttpServer())
        .get('/api/docs')
        .expect(200);

      expect(response.headers['content-type']).toContain('text/html');
      expect(response.text).not.toContain('Scalar');
    } finally {
      await app.close();
    }
  });

  it('fails clearly when ui is scalar and the package is not installed', async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [DocumentedControllersModule],
    }).compile();
    const app = moduleFixture.createNestApplication();
    vi.doMock('@scalar/nestjs-api-reference', () => {
      throw new Error("Cannot find package '@scalar/nestjs-api-reference'");
    });
    try {
      await expect(setupOpenApi(app, openApiDocument)).rejects.toThrow(
        'Scalar UI is selected but "@scalar/nestjs-api-reference" is not installed',
      );
    } finally {
      vi.doUnmock('@scalar/nestjs-api-reference');
      await app.close();
    }
  });

  it('serves only the JSON document when ui is false', async () => {
    const app = await createApp(false);
    try {
      await request(app.getHttpServer()).get('/api/docs').expect(404);
      const response = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);

      expect(response.body.info.title).toBe('API');
    } finally {
      await app.close();
    }
  });
});

describe('documented controllers', () => {
  let app: INestApplication;

  interface ResponseDoc {
    description?: string;
    content?: Record<string, { schema?: unknown; example?: unknown }>;
    headers?: Record<string, { example?: unknown }>;
  }

  interface SchemaDoc {
    properties?: Record<string, { description?: string; example?: unknown }>;
  }

  interface OperationDoc {
    parameters?: { schema?: { example?: unknown } }[];
    responses: Record<string, ResponseDoc>;
  }

  type DocumentedSchema = {
    $ref?: string;
    type?: string;
    format?: string;
    items?: DocumentedSchema;
    anyOf?: DocumentedSchema[];
    properties?: Record<string, DocumentedSchema>;
    required?: string[];
  };

  /** The stable part of a schema: its shape, without descriptions or examples. */
  const schemaShape = (schema: DocumentedSchema | undefined): unknown => {
    if (!schema) {
      return undefined;
    }

    if (schema.$ref) {
      return schema.$ref;
    }

    const shape: Record<string, unknown> = {};

    if (schema.type) {
      shape.type = schema.type;
    }

    if (schema.format) {
      shape.format = schema.format;
    }

    if (schema.items) {
      shape.items = schemaShape(schema.items);
    }

    if (schema.anyOf) {
      shape.anyOf = schema.anyOf.map(schemaShape);
    }

    if (schema.properties) {
      shape.properties = Object.fromEntries(
        Object.entries(schema.properties).map(([name, property]) => [
          name,
          schemaShape(property),
        ]),
      );
    }

    if (schema.required) {
      shape.required = schema.required;
    }

    return shape;
  };

  const byName = ([a]: [string, unknown], [b]: [string, unknown]): number =>
    a.localeCompare(b);

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [DocumentedControllersModule],
    }).compile();

    app = moduleFixture.createNestApplication();
  });

  afterEach(async () => {
    await app.close();
  });

  it('documents request and response fields with descriptions and examples', () => {
    const document = createOpenApiDocument(app, {
      ...openApiDocument,
      include: [DocumentedControllersModule],
    });

    const paths = document.paths as unknown as Record<
      string,
      Record<string, OperationDoc | undefined>
    >;
    const schemas = document.components!.schemas as unknown as Record<
      string,
      SchemaDoc
    >;

    const signIn = paths['/auth/sign-in'].post!;
    const signedIn = signIn.responses['200'];
    const user = schemas.User_Output.properties!;
    const signInBody = schemas.SignIn.properties!;

    expect(signedIn.content?.['application/json'].schema).toEqual({
      $ref: '#/components/schemas/UserResponse_Output',
    });
    expect(signedIn.content?.['application/json'].example).toBeDefined();
    expect(signedIn.headers?.['Set-Cookie'].example).toBeDefined();
    expect(
      paths['/users/{id}'].get?.parameters?.[0].schema?.example,
    ).toBeDefined();
    expect(signIn.responses['401'].description).toBeDefined();
    expect(user.email.description).toBeDefined();
    expect(user.email.example).toBeDefined();
    expect(signInBody.email.description).toBeDefined();
    expect(signInBody.email.example).toBeDefined();
  });

  it('gives every documented error response the shared envelope', () => {
    const document = createOpenApiDocument(app, {
      ...openApiDocument,
      include: [DocumentedControllersModule],
    });

    const paths = document.paths as unknown as Record<
      string,
      Record<string, OperationDoc | undefined>
    >;
    const errorStatuses = ['400', '401', '403', '404', '409', '429', '503'];
    let checked = 0;

    for (const operations of Object.values(paths)) {
      for (const operation of Object.values(operations)) {
        for (const status of errorStatuses) {
          const response = operation?.responses[status];

          if (!response) {
            continue;
          }

          checked += 1;
          expect(
            response.content?.['application/json'].schema,
            `${status}`,
          ).toEqual({ $ref: '#/components/schemas/ApiError' });
        }
      }
    }

    expect(checked).toBeGreaterThan(0);
  });

  it('keeps the documented shapes stable', () => {
    const document = createOpenApiDocument(app, {
      ...openApiDocument,
      include: [DocumentedControllersModule],
    });

    const paths = document.paths as unknown as Record<
      string,
      Record<
        string,
        | {
            parameters?: {
              name: string;
              in: string;
              required?: boolean;
              schema?: DocumentedSchema;
            }[];
            requestBody?: {
              content?: Record<string, { schema?: DocumentedSchema }>;
            };
            responses: Record<string, ResponseDoc>;
          }
        | undefined
      >
    >;
    const schemas = document.components!.schemas as unknown as Record<
      string,
      DocumentedSchema
    >;

    const summary = {
      paths: Object.fromEntries(
        Object.entries(paths)
          .sort(byName)
          .map(([path, operations]) => [
            path,
            Object.fromEntries(
              Object.entries(operations)
                .sort(byName)
                .map(([method, operation]) => [
                  method,
                  {
                    parameters: operation?.parameters?.map((parameter) => ({
                      name: parameter.name,
                      in: parameter.in,
                      required: parameter.required ?? false,
                      schema: schemaShape(parameter.schema),
                    })),
                    request: schemaShape(
                      operation?.requestBody?.content?.['application/json']
                        ?.schema,
                    ),
                    responses: Object.fromEntries(
                      Object.entries(operation?.responses ?? {})
                        .sort(byName)
                        .map(([status, response]) => [
                          status,
                          {
                            body: schemaShape(
                              response.content?.['application/json']?.schema as
                                DocumentedSchema | undefined,
                            ),
                            headers: response.headers
                              ? Object.keys(response.headers).sort()
                              : undefined,
                          },
                        ]),
                    ),
                  },
                ]),
            ),
          ]),
      ),
      schemas: Object.fromEntries(
        Object.entries(schemas)
          .sort(byName)
          .map(([name, schema]) => [name, schemaShape(schema)]),
      ),
    };

    expect(summary).toMatchSnapshot();

    for (const name of Object.keys(schemas)) {
      // A component named after its class is a schema that forgot its `id`.
      expect(name).not.toContain('Dto');
    }
  });
});
