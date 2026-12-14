import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { apiKeyNameMaxLength, apiKeyScopes } from '../api-key.types.js';
import { validationMessages } from '../../../common/dto/validation-messages.js';

/** One capability a key may hold. */
export const apiKeyScopeSchema = z
  .enum(apiKeyScopes, validationMessages.invalidValue)
  .meta({
    id: 'ApiKeyScope',
    description:
      'What a key may do: `read` covers `GET` and `HEAD`, `write` covers requests that change something.',
  });

/** A key as the web app lists it: its id, never its secret. */
export const apiKeySchema = z
  .object({
    id: z.string().meta({
      description: 'The public part of the key, which its bearer token names.',
      example: '0123456789abcdef',
    }),
    name: z.string().nullable().meta({
      description:
        'The label its owner chose, or `null` for a key created before names existed.',
    }),
    scopes: z.array(apiKeyScopeSchema).meta({
      description: 'What the key may do.',
    }),
    createdAt: z.iso.datetime().meta({
      description: 'When the key was created, as an ISO 8601 timestamp.',
    }),
    expiresAt: z.iso.datetime().meta({
      description: 'When the key stops working, as an ISO 8601 timestamp.',
    }),
    lastUsedAt: z.iso.datetime().nullable().meta({
      description:
        'When the key last authenticated a request, at most once a minute, or `null` while unused.',
    }),
    revokedAt: z.iso.datetime().nullable().meta({
      description:
        'When the key was revoked, or `null` while it still works. A revoked key keeps its row.',
    }),
  })
  .meta({
    id: 'ApiKey',
    description: 'An API key without its secret.',
  });

/** One API key, without its secret. */
export class ApiKeyDto extends createZodDto(apiKeySchema) {}

const createdApiKeySchema = apiKeySchema
  .extend({
    key: z.string().meta({
      description:
        'The whole key. It is shown once and stored nowhere, so a customer who loses it revokes it and creates another.',
      example: 'cat_0123456789abcdef_zJ3k9Qx7v1Tb8mR2',
    }),
  })
  .meta({ id: 'CreatedApiKey' });

/** A key just created: the only response that carries the secret. */
export class CreatedApiKeyDto extends createZodDto(createdApiKeySchema) {}

const createApiKeySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, validationMessages.tooShort)
      .max(apiKeyNameMaxLength, validationMessages.tooLong)
      .optional()
      .meta({
        description: 'An optional label for the key, at most 64 characters.',
        example: 'Deploy script',
      }),
    scopes: z
      .array(apiKeyScopeSchema)
      .min(1, validationMessages.tooFew)
      .max(apiKeyScopes.length, validationMessages.tooLong)
      .optional()
      .meta({
        description:
          'What the key may do. Both scopes when omitted, which is what keys had before scopes existed.',
        example: ['read'],
      }),
  })
  .strict()
  .meta({ id: 'CreateApiKey' });

/** What `POST /auth/api-keys` accepts. */
export class CreateApiKeyDto extends createZodDto(createApiKeySchema) {}

const apiKeysResponseSchema = z.array(apiKeySchema).meta({
  id: 'ApiKeysResponse',
  description: "The account's API keys, oldest first.",
});

/** The API keys of the signed-in account. */
export class ApiKeysResponseDto extends createZodDto(apiKeysResponseSchema) {}
