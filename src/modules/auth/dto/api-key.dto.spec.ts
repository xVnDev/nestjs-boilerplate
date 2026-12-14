import {
  ApiKeyDto,
  ApiKeysResponseDto,
  CreateApiKeyDto,
  CreatedApiKeyDto,
} from './api-key.dto.js';

const createdAt = '2026-12-13T10:00:00.000Z';
const expiresAt = '2027-12-13T10:00:00.000Z';

const key = {
  id: '0123456789abcdef',
  name: 'Deploy script',
  scopes: ['read'],
  createdAt,
  expiresAt,
  lastUsedAt: null,
  revokedAt: null,
};

describe('ApiKeyDto', () => {
  it('describes one key without its secret', () => {
    const result = ApiKeyDto.schema.safeParse(key);

    expect(result.success).toBe(true);
    expect(result.data).toEqual(key);
  });

  it('requires the id, the scopes and both timestamps', () => {
    for (const field of ['id', 'scopes', 'createdAt', 'expiresAt'] as const) {
      const { [field]: _omitted, ...rest } = key;

      expect(ApiKeyDto.schema.safeParse(rest).success).toBe(false);
    }
  });

  it('accepts a key created before names existed', () => {
    expect(ApiKeyDto.schema.safeParse({ ...key, name: null }).success).toBe(
      true,
    );
  });

  it('accepts only the read and write scopes', () => {
    expect(
      ApiKeyDto.schema.safeParse({ ...key, scopes: ['admin'] }).success,
    ).toBe(false);
  });

  it('allows an unused key without a use or revoke time', () => {
    expect(
      ApiKeyDto.schema.safeParse({
        ...key,
        lastUsedAt: createdAt,
        revokedAt: expiresAt,
      }).success,
    ).toBe(true);
  });

  it('accepts the timestamps only as ISO 8601 strings', () => {
    expect(
      ApiKeyDto.schema.safeParse({ ...key, createdAt: '2026-12-13' }).success,
    ).toBe(false);
    expect(
      ApiKeyDto.schema.safeParse({ ...key, expiresAt: 'next year' }).success,
    ).toBe(false);
    expect(
      ApiKeyDto.schema.safeParse({ ...key, lastUsedAt: 'just now' }).success,
    ).toBe(false);
  });

  it('rejects an id that is not a string', () => {
    expect(ApiKeyDto.schema.safeParse({ ...key, id: 123 }).success).toBe(false);
  });

  it('names its output type for the OpenAPI document', () => {
    expect(ApiKeyDto.Output).toBeDefined();
  });

  it('builds the input through create', () => {
    expect(ApiKeyDto.create(key)).toEqual(key);
  });
});

describe('CreateApiKeyDto', () => {
  it('accepts no body, which asks for both scopes', () => {
    expect(CreateApiKeyDto.schema.safeParse({}).success).toBe(true);
  });

  it('trims the name and keeps at most 64 characters', () => {
    const parsed = CreateApiKeyDto.schema.safeParse({ name: '  Deploy  ' });

    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({ name: 'Deploy' });
    expect(
      CreateApiKeyDto.schema.safeParse({ name: 'a'.repeat(65) }).success,
    ).toBe(false);
  });

  it('refuses an empty name', () => {
    expect(CreateApiKeyDto.schema.safeParse({ name: '   ' }).success).toBe(
      false,
    );
  });

  it('accepts one or both scopes, and refuses an empty list', () => {
    expect(
      CreateApiKeyDto.schema.safeParse({ scopes: ['write'] }).success,
    ).toBe(true);
    expect(
      CreateApiKeyDto.schema.safeParse({ scopes: ['read', 'write'] }).success,
    ).toBe(true);
    expect(CreateApiKeyDto.schema.safeParse({ scopes: [] }).success).toBe(
      false,
    );
  });

  it('refuses a scope a key cannot hold', () => {
    expect(
      CreateApiKeyDto.schema.safeParse({ scopes: ['admin'] }).success,
    ).toBe(false);
  });

  it('refuses a name that is not a string', () => {
    expect(CreateApiKeyDto.schema.safeParse({ name: 42 }).success).toBe(false);
  });

  it('refuses a field this route does not accept', () => {
    expect(CreateApiKeyDto.schema.safeParse({ admin: true }).success).toBe(
      false,
    );
  });
});

describe('CreatedApiKeyDto', () => {
  it('carries the whole key, which no other response does', () => {
    expect(
      CreatedApiKeyDto.schema.safeParse({
        ...key,
        key: 'cat_0123456789abcdef_zJ3k9Qx7v1Tb8mR2',
      }).success,
    ).toBe(true);
  });

  it('refuses a created key without the secret', () => {
    expect(CreatedApiKeyDto.schema.safeParse(key).success).toBe(false);
  });
});

describe('ApiKeysResponseDto', () => {
  it('lists the keys of an account', () => {
    expect(ApiKeysResponseDto.schema.safeParse([key, key]).success).toBe(true);
  });

  it('accepts an account without keys', () => {
    expect(ApiKeysResponseDto.schema.safeParse([]).success).toBe(true);
  });

  it('refuses a response that is not a list', () => {
    expect(ApiKeysResponseDto.schema.safeParse(key).success).toBe(false);
  });

  it('refuses a list with a key of the wrong shape', () => {
    expect(
      ApiKeysResponseDto.schema.safeParse([{ ...key, createdAt: 'now' }])
        .success,
    ).toBe(false);
  });
});
