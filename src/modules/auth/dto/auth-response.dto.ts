import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { openApiExamples } from '../../../common/openapi/examples.js';
import { userSchema } from '../../users/dto/user.dto.js';

/** What every route that answers with an account returns. */
const userResponseSchema = z
  .object({
    user: userSchema,
    mfaRequired: z.boolean().optional().meta({
      description:
        'True when the account has MFA enabled and the session is waiting for a second factor.',
    }),
  })
  .meta({ id: 'UserResponse' });

/** The signed-in account. */
export class UserResponseDto extends createZodDto(userResponseSchema) {}

/** One row of the "your sessions" list. */
const sessionSchema = z
  .object({
    id: z.uuid().meta({
      description: 'The unique identifier of the session.',
      example: openApiExamples.sessionId,
    }),
    createdAt: z.iso.datetime().meta({
      description: 'When the session was created.',
      example: openApiExamples.sessionCreatedAt,
    }),
    expiresAt: z.iso.datetime().meta({
      description: 'When the session expires, however active it is.',
      example: openApiExamples.sessionExpiresAt,
    }),
    lastActiveAt: z.iso.datetime().meta({
      description: 'When the session last made a request.',
      example: openApiExamples.sessionLastActiveAt,
    }),
    mfa: z.enum(['pending', 'verified']).optional().meta({
      description:
        'How far a second factor got: `pending` until it passes, then `verified`. Omitted when the sign-in needs no second factor.',
      example: 'verified',
    }),
    metadata: z
      .record(z.string(), z.unknown())
      .optional()
      .meta({
        description:
          'What the session knows about the client that signed in: user agent, IP address, device name.',
        example: {
          userAgent: openApiExamples.userAgent,
          ipAddress: openApiExamples.ipAddress,
        },
      }),
    current: z.boolean().meta({
      description: 'Whether this request used the session.',
      example: true,
    }),
  })
  .meta({
    id: 'Session',
    description: 'One place an account is signed in.',
  });

const sessionsResponseSchema = z
  .object({
    sessions: z.array(sessionSchema).meta({
      description: 'The signed-in account sessions, oldest first.',
    }),
  })
  .meta({ id: 'SessionsResponse' });

/** The "your sessions" list. */
export class SessionsResponseDto extends createZodDto(sessionsResponseSchema) {}

/** What a token endpoint returns to a client that signed in. */
const tokenPairSchema = z
  .object({
    accessToken: z.string().meta({
      description:
        'The signed JWT to send as `Authorization: Bearer <accessToken>`.',
      example: openApiExamples.accessToken,
    }),
    expiresIn: z.number().int().positive().meta({
      description: 'How many seconds the access token stays valid.',
      example: openApiExamples.expiresIn,
    }),
    refreshToken: z.string().meta({
      description:
        'An opaque, single-use token: exchange it at `POST /auth/token/refresh` for a new pair.',
      example: openApiExamples.refreshToken,
    }),
  })
  .meta({
    id: 'TokenPair',
    description: 'An access token and the refresh token that replaces it.',
  });

/** The token pair an access-token client signs in with. */
export class TokenPairDto extends createZodDto(tokenPairSchema) {}

const emailVerificationSentSchema = z
  .object({
    sent: z.boolean().meta({
      description:
        'Whether the mail went out. `false` while the one-a-minute cooldown runs, or when the transport failed.',
      example: openApiExamples.sent,
    }),
  })
  .meta({ id: 'EmailVerificationSent' });

/** The answer to a request for a new verification link. */
export class EmailVerificationSentDto extends createZodDto(
  emailVerificationSentSchema,
) {}
