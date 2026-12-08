import {
  adminOpenApiDocument,
  openApiDocuments,
  userOpenApiDocument,
} from './openapi.config.js';

describe('openApiDocuments', () => {
  it('has one document per audience', () => {
    expect(openApiDocuments).toEqual([
      adminOpenApiDocument,
      userOpenApiDocument,
    ]);
    expect(openApiDocuments.map((document) => document.name)).toEqual([
      'admin',
      'user',
    ]);
  });

  it('serves each document on a unique path', () => {
    const paths = openApiDocuments.map((document) => document.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it.each(openApiDocuments)(
    'describes the $name document completely',
    (document) => {
      expect(document.name).toMatch(/^(admin|user)$/);
      expect(document.title).not.toBe('');
      expect(document.description).not.toBe('');
      expect(document.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(document.path).toBe(document.path.replace(/^\/+|\/+$/g, ''));
      expect(document.path.endsWith(document.name)).toBe(true);
    },
  );

  it('keeps the admin and user metadata distinct', () => {
    expect(adminOpenApiDocument.title).not.toBe(userOpenApiDocument.title);
    expect(adminOpenApiDocument.path).not.toBe(userOpenApiDocument.path);
    expect(adminOpenApiDocument.description).not.toBe(
      userOpenApiDocument.description,
    );
  });
});
