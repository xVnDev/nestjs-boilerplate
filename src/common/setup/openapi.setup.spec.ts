import { Controller, Get, Module } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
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
});
