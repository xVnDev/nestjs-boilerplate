import type { Type } from '@nestjs/common';
import { AuthModule } from '../modules/auth/auth.module.js';
import { UsersModule } from '../modules/users/users.module.js';

/** UI provider mounted alongside the OpenAPI document. */
export type OpenApiUi = 'swagger' | 'scalar' | false;

/** The OpenAPI document the application serves. */
export interface OpenApiDocumentConfig {
  /** URL segment under the API prefix that serves the reference. */
  path: string;
  title: string;
  description: string;
  version: string;
  /** UI provider: Nest's Swagger UI, Scalar, or none (JSON only). */
  ui: OpenApiUi;
  include?: Type<unknown>[];
}

export const openApiDocument: OpenApiDocumentConfig = {
  path: 'docs',
  title: 'API',
  description: 'Endpoints exposed by the application.',
  version: '1.0.0',
  ui: 'scalar',
  include: [AuthModule, UsersModule],
};
