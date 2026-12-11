import type { Type } from '@nestjs/common';
import { AuthModule } from '../modules/auth/auth.module.js';
import { UsersModule } from '../modules/users/users.module.js';

/**
 * One independently generated OpenAPI document.
 *
 * `include` limits the routes of the document to the given modules, so each
 * audience can grow its own set of modules without leaking operations into the
 * other document.
 */
export interface OpenApiDocumentConfig {
  name: 'admin' | 'user';
  /** URL segment under the API prefix that serves the reference. */
  path: string;
  title: string;
  description: string;
  version: string;
  include?: Type<unknown>[];
}

export const adminOpenApiDocument: OpenApiDocumentConfig = {
  name: 'admin',
  path: 'docs/admin',
  title: 'Admin API',
  description:
    'Endpoints reserved for administrators. Every operation requires an elevated access token.',
  version: '1.0.0',
  include: [AuthModule, UsersModule],
};

export const userOpenApiDocument: OpenApiDocumentConfig = {
  name: 'user',
  path: 'docs/user',
  title: 'User API',
  description: 'Endpoints available to every signed-in user.',
  version: '1.0.0',
  include: [AuthModule, UsersModule],
};

/** Every document the application serves, one per audience. */
export const openApiDocuments: readonly OpenApiDocumentConfig[] = [
  adminOpenApiDocument,
  userOpenApiDocument,
];
