import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';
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
  openApiDocument,
  sessionCookieName,
} from '../../config/index.js';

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

type ScalarApiReference = (
  configuration: Record<string, unknown>,
) => (...args: unknown[]) => void;

/**
 * Serves one reference (when a UI is configured) and one JSON definition under
 * `<API_PREFIX>/<options.path>` and `<API_PREFIX>/<options.path>-json`.
 */
export async function setupOpenApi(
  app: INestApplication,
  options: OpenApiDocumentConfig = openApiDocument,
): Promise<void> {
  const apiPrefix = app
    .get(ConfigService)
    .getOrThrow<AppConfig['apiPrefix']>('app.apiPrefix');
  const prefix = apiPrefix.endsWith('/') ? apiPrefix : `${apiPrefix}/`;
  const path = `${prefix}${options.path}`;
  const jsonDocumentUrl = `${path}-json`;
  const documentFactory = () => createOpenApiDocument(app, options);
  const { ui } = options;

  // Serve the document without the default Swagger UI unless `ui` selects it,
  // then optionally mount Scalar on the reference path with the JSON
  // definition as its source.
  SwaggerModule.setup(path, app, documentFactory, {
    ui: ui === 'swagger',
    raw: ['json'],
    jsonDocumentUrl,
  });

  if (ui === 'scalar') {
    const scalar = await (
      import('@scalar/nestjs-api-reference') as Promise<{
        apiReference: ScalarApiReference;
      }>
    ).catch((cause) => {
      throw new Error(
        'Scalar UI is selected but "@scalar/nestjs-api-reference" is not installed. Install it or set `openApiDocument.ui` to "swagger" or false.',
        { cause },
      );
    });
    const reference = scalar.apiReference({ url: `/${jsonDocumentUrl}` });
    const referencePath = `/${path}`;

    // `app.use(mountPath, ...)` matches every descendant path too, so Scalar
    // would answer under `/docs/anything`. Only the exact reference path is
    // allowed; any subpath falls through to Nest's 404 handler.
    app.use(
      referencePath,
      (req: Request, res: Response, next: NextFunction) => {
        const [pathname] = req.originalUrl.split('?');

        if (pathname === referencePath) {
          reference(req, res, next);
          return;
        }

        next();
      },
    );
  }
}
