import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { openApiExamples } from '../../../common/openapi/examples.js';
import { SecurityEventType } from '../events/security-events.js';

/**
 * One row of the account's security history. The `type` stays a plain string:
 * the stable names are documented, but a release that adds one must not break
 * a client generated from an older document.
 */
const securityEventSchema = z
  .object({
    id: z.uuid().meta({
      description: 'The unique identifier of the event.',
      example: openApiExamples.securityEventId,
    }),
    userId: z.uuid().nullable().meta({
      description:
        'The account the event is about, or `null` for an event with no account, such as a failed sign-in for an unknown address.',
      example: openApiExamples.userId,
    }),
    type: z.string().meta({
      description:
        'One of the stable event names, such as `auth.sign_in.succeeded` or `auth.password.changed`. A name never changes after it ships.',
      example: SecurityEventType.signInSucceeded,
    }),
    ip: z.string().nullable().meta({
      description:
        'The client address, or `null` when the flow had no request.',
      example: openApiExamples.ipAddress,
    }),
    userAgent: z.string().nullable().meta({
      description:
        'The client user agent, or `null` when the flow had no request.',
      example: openApiExamples.userAgent,
    }),
    metadata: z
      .record(z.string(), z.unknown())
      .nullable()
      .meta({
        description:
          'Details of the event. A credential, a token or a hash is replaced with `[redacted]`, never stored.',
        example: { method: 'password' },
      }),
    createdAt: z.iso.datetime().meta({
      description: 'When the event happened, as an ISO 8601 timestamp.',
      example: openApiExamples.createdAt,
    }),
  })
  .meta({
    id: 'SecurityEvent',
    description: 'One security-relevant thing that happened to an account.',
  });

/** One event of the account's security history. */
export class SecurityEventDto extends createZodDto(securityEventSchema) {}

const securityEventsResponseSchema = z
  .object({
    events: z.array(securityEventSchema).meta({
      description: 'The newest events of the account, newest first.',
    }),
  })
  .meta({ id: 'SecurityEventsResponse' });

/** The account's security history. */
export class SecurityEventsResponseDto extends createZodDto(
  securityEventsResponseSchema,
) {}
