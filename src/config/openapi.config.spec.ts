import { openApiDocument } from './openapi.config.js';

describe('openApiDocument', () => {
  it('describes the document completely', () => {
    expect(openApiDocument.title).not.toBe('');
    expect(openApiDocument.description).not.toBe('');
    expect(openApiDocument.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(openApiDocument.path).toBe(
      openApiDocument.path.replace(/^\/+|\/+$/g, ''),
    );
    expect(['swagger', 'scalar', false]).toContain(openApiDocument.ui);
  });
});
