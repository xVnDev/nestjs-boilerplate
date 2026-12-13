import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { apiReference } from '@scalar/nestjs-api-reference';
import type { OpenAPIObject } from '@nestjs/swagger';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { AppModule } from '../../app.module.js';
import { ApiErrorDto } from '../dto/api-error.dto.js';
import type {
  AppConfig,
  AuthConfig,
  OpenApiDocumentConfig,
} from '../../config/index.js';
import {
  authConfig,
  openApiDocuments,
  sessionCookieName,
} from '../../config/index.js';

/** Removes the leading and trailing slashes of a URL segment. */
function trimSlashes(segment: string): string {
  let start = 0;
  let end = segment.length;

  while (start < end && segment[start] === '/') {
    start += 1;
  }

  while (end > start && segment[end - 1] === '/') {
    end -= 1;
  }

  return segment.slice(start, end);
}

/** Joins URL segments with single slashes and without a leading slash. */
export function joinUrl(...segments: string[]): string {
  return segments.map(trimSlashes).filter(Boolean).join('/');
}

export function createOpenApiDocument(
  app: INestApplication,
  document: OpenApiDocumentConfig,
): OpenAPIObject {
  // The factory is synchronous; `registerAs` only types its result as possibly
  // asynchronous because `ConfigFactory` also accepts async factories.
  const cookieName = sessionCookieName(authConfig() as AuthConfig);
  const config = new DocumentBuilder()
    .setOpenAPIVersion('3.1.0')
    .setTitle(document.title)
    .setDescription(document.description)
    .setVersion(document.version)
    // Web clients send the `HttpOnly` session cookie set at sign-in; mobile
    // and API clients send `Authorization: Bearer <access token>`. Either one
    // authenticates a request, so the document offers both.
    .addCookieAuth(cookieName, {
      type: 'apiKey',
      description: 'Session cookie set by `POST /auth/sign-in`.',
    })
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Access token issued by `POST /auth/token`.',
      },
      'bearer',
    )
    .addSecurityRequirements('cookie')
    .addSecurityRequirements('bearer')
    .build();

  // `nestjs-zod` emits the schemas with JSON Schema keywords, so the document
  // goes through its cleanup pass to become valid OpenAPI.
  return cleanupOpenApiDoc(
    SwaggerModule.createDocument(app, config, {
      include: document.include ?? [AppModule],
      deepScanRoutes: true,
      extraModels: [ApiErrorDto],
    }),
    { version: '3.1' },
  );
}

/**
 * Serves one Scalar reference and one JSON definition per configured audience
 * under `<API_PREFIX>/<document.path>` and `<API_PREFIX>/<document.path>-json`.
 */
export function setupOpenApi(app: INestApplication): void {
  const apiPrefix = app
    .get(ConfigService)
    .getOrThrow<AppConfig['apiPrefix']>('app.apiPrefix');

  for (const document of openApiDocuments) {
    const path = joinUrl(apiPrefix, document.path);
    const jsonDocumentUrl = `${path}-json`;
    const documentFactory = () => createOpenApiDocument(app, document);

    // Serve the document without the default Swagger UI, then mount Scalar on
    // the reference path with the JSON definition as its source.
    SwaggerModule.setup(path, app, documentFactory, {
      ui: false,
      raw: ['json'],
      jsonDocumentUrl,
    });

    app.use(`/${path}`, apiReference({ url: `/${jsonDocumentUrl}` }));
  }
}
