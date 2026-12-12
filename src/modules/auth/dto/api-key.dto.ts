import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/** A key as the web app lists it: its id, never its secret. */
export const apiKeySchema = z
  .object({
    id: z.string().meta({
      description: 'The public part of the key, which its bearer token names.',
      example: '0123456789abcdef',
    }),
    createdAt: z.iso.datetime().meta({
      description: 'When the key was created, as an ISO 8601 timestamp.',
    }),
    expiresAt: z.iso.datetime().meta({
      description: 'When the key stops working, as an ISO 8601 timestamp.',
    }),
  })
  .meta({
    id: 'ApiKey',
    description: 'An API key without its secret.',
  });

/** One API key, without its secret. */
export class ApiKeyDto extends createZodDto(apiKeySchema) {}

const createdApiKeySchema = apiKeySchema.extend({
  key: z.string().meta({
    description:
      'The whole key. It is shown once and stored nowhere, so a customer who loses it revokes it and creates another.',
    example: 'cat_0123456789abcdef_zJ3k9Qx7v1Tb8mR2',
  }),
});

/** A key just created: the only response that carries the secret. */
export class CreatedApiKeyDto extends createZodDto(createdApiKeySchema) {}

const apiKeysResponseSchema = z.array(apiKeySchema).meta({
  description: "The account's API keys, oldest first.",
});

/** The API keys of the signed-in account. */
export class ApiKeysResponseDto extends createZodDto(apiKeysResponseSchema) {}
