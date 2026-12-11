import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { createZodDto } from 'nestjs-zod';
import request from 'supertest';
import { z } from 'zod';
import { AppModule } from '../../app.module.js';
import { adminOpenApiDocument } from '../../config/index.js';
import {
  createOpenApiDocument,
  joinUrl,
  setupOpenApi,
} from './openapi.setup.js';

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

describe('joinUrl', () => {
  it('joins segments with single slashes', () => {
    expect(joinUrl('api', 'docs/admin')).toBe('api/docs/admin');
  });

  it('trims leading and trailing slashes', () => {
    expect(joinUrl('/api/', '/docs/admin/')).toBe('api/docs/admin');
  });

  it('skips empty segments', () => {
    expect(joinUrl('api', '', 'docs')).toBe('api/docs');
  });
});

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
      ...adminOpenApiDocument,
      include: [AdminExampleModule],
    });

    expect(document.info.title).toBe('Admin API');
    expect(Object.keys(document.paths)).toEqual(['/admin/example']);
  });

  it('builds an independent document per audience', () => {
    const adminDocument = createOpenApiDocument(app, {
      ...adminOpenApiDocument,
      include: [AdminExampleModule],
    });
    const userDocument = createOpenApiDocument(app, {
      ...adminOpenApiDocument,
      include: [UserExampleModule],
    });

    expect(adminDocument).not.toBe(userDocument);
    expect(Object.keys(adminDocument.paths)).toEqual(['/admin/example']);
    expect(Object.keys(userDocument.paths)).toEqual(['/example']);
  });

  it('offers the session cookie and the bearer token', () => {
    const document = createOpenApiDocument(app, {
      ...adminOpenApiDocument,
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
      ...adminOpenApiDocument,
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
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupOpenApi(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it.each(['admin', 'user'])('serves the %s reference', async (audience) => {
    const response = await request(app.getHttpServer())
      .get(`/api/docs/${audience}`)
      .expect(200);

    expect(response.headers['content-type']).toContain('text/html');
    expect(response.text).toContain('Scalar');
    expect(response.text).toContain(`/api/docs/${audience}-json`);
  });

  it.each([
    ['admin', 'Admin API'],
    ['user', 'User API'],
  ])('serves the %s JSON document', async (audience, title) => {
    const response = await request(app.getHttpServer())
      .get(`/api/docs/${audience}-json`)
      .expect(200);

    expect(response.body.info.title).toBe(title);
  });

  it('documents request and response fields with descriptions and examples', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs/admin-json')
      .expect(200);

    const { paths, components } = response.body;
    const signIn = paths['/auth/sign-in'].post;
    const user = components.schemas.User_Output.properties;
    const signInBody = components.schemas.SignInDto.properties;

    expect(signIn.responses['200'].content['application/json'].schema).toEqual({
      $ref: '#/components/schemas/UserResponseDto_Output',
    });
    expect(
      signIn.responses['200'].content['application/json'].example,
    ).toBeDefined();
    expect(signIn.responses['200'].headers['Set-Cookie'].example).toBeDefined();
    expect(paths['/users/{id}'].get.parameters[0].schema.example).toBeDefined();
    expect(signIn.responses['401'].description).toBeDefined();
    expect(user.email.description).toBeDefined();
    expect(user.email.example).toBeDefined();
    expect(signInBody.email.description).toBeDefined();
    expect(signInBody.email.example).toBeDefined();
  });
});
