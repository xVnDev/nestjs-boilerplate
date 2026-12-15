import { Faker, base, en } from '@faker-js/faker';
import type { HeaderObject } from '@nestjs/swagger';

/**
 * One seeded faker for every example the OpenAPI documents show, so a schema
 * change does not move the examples around and a build is reproducible.
 */
const faker = new Faker({ locale: [en, base] });
faker.seed(20_260_101);

const now = new Date('2026-01-01T00:00:00.000Z');
const userId = faker.string.uuid();
const createdAt = faker.date.past({ years: 1, refDate: now });
const updatedAt = faker.date.between({ from: createdAt, to: now });
const sessionCreatedAt = faker.date.recent({ days: 1, refDate: now });
const sessionLastActiveAt = faker.date.between({
  from: sessionCreatedAt,
  to: now,
});
const sessionExpiresAt = faker.date.future({ years: 1, refDate: now });

/** The examples shared by the request and response schemas. */
export const openApiExamples = {
  userId,
  email: faker.internet
    .email({ provider: 'example.com', allowSpecialCharacters: false })
    .toLowerCase(),
  password: faker.internet.password({ length: 16, memorable: true }),
  token: faker.string.alphanumeric(64),
  usersCursor: Buffer.from(
    `${createdAt.toISOString()}|${userId}`,
    'utf8',
  ).toString('base64url'),
  accessToken: [
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
    'eyJzdWIiOiJhZGEiLCJpYXQiOjE3OTAwMDAwMDB9',
    faker.string.alphanumeric(43),
  ].join('.'),
  refreshToken: faker.string.alphanumeric(64),
  expiresIn: 900,
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
  role: 'customer',
  roles: ['customer'],
  sessionId: faker.string.uuid(),
  sessionCreatedAt: sessionCreatedAt.toISOString(),
  sessionLastActiveAt: sessionLastActiveAt.toISOString(),
  sessionExpiresAt: sessionExpiresAt.toISOString(),
  userAgent: faker.internet.userAgent(),
  ipAddress: faker.internet.ipv4(),
  securityEventId: faker.string.uuid(),
  sent: true,
  requestId: faker.string.uuid(),
};

const user = {
  id: openApiExamples.userId,
  email: openApiExamples.email,
  emailVerified: false,
  roles: openApiExamples.roles,
  createdAt: openApiExamples.createdAt,
  updatedAt: openApiExamples.updatedAt,
};

const session = {
  id: openApiExamples.sessionId,
  createdAt: openApiExamples.sessionCreatedAt,
  expiresAt: openApiExamples.sessionExpiresAt,
  lastActiveAt: openApiExamples.sessionLastActiveAt,
  mfa: 'verified',
  metadata: {
    userAgent: openApiExamples.userAgent,
    ipAddress: openApiExamples.ipAddress,
  },
  current: true,
};

const securityEvent = {
  id: openApiExamples.securityEventId,
  userId: openApiExamples.userId,
  type: 'auth.sign_in.succeeded',
  ip: openApiExamples.ipAddress,
  userAgent: openApiExamples.userAgent,
  metadata: { method: 'password' },
  createdAt: openApiExamples.createdAt,
};

/** The concrete bodies the response decorators show in the reference. */
export const openApiResponseExamples = {
  user,
  userResponse: { user },
  usersResponse: { users: [user], nextCursor: null },
  sessionsResponse: { sessions: [session] },
  securityEventsResponse: { events: [securityEvent] },
  tokenPair: {
    accessToken: openApiExamples.accessToken,
    expiresIn: openApiExamples.expiresIn,
    refreshToken: openApiExamples.refreshToken,
  },
  emailVerificationSent: { sent: openApiExamples.sent },
  apiError: {
    statusCode: 401,
    errorCode: 'invalid_credentials',
    message: 'Invalid email or password',
    requestId: openApiExamples.requestId,
  },
  validationError: {
    statusCode: 400,
    errorCode: 'validation_failed',
    message: 'The request body is invalid',
    details: [{ field: 'email', code: 'validation.email.invalid' }],
    requestId: openApiExamples.requestId,
  },
};

const sessionToken = faker.string.alphanumeric(43);
const sessionCookie = `__Host-sid=${sessionToken}; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=Lax`;
const clearedSessionCookie = `__Host-sid=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`;

/** The response headers a sign-in, a sign-out and a rate limit add. */
export const openApiHeaders = {
  sessionCookie: {
    description:
      'The `HttpOnly` session cookie. Browsers store it and send it on later requests.',
    schema: { type: 'string' },
    example: sessionCookie,
  } satisfies HeaderObject,
  clearedSessionCookie: {
    description:
      'Clears the session cookie. Only sent when the request carried one.',
    schema: { type: 'string' },
    example: clearedSessionCookie,
  } satisfies HeaderObject,
  retryAfter: {
    description: 'How many seconds the client waits before it tries again.',
    schema: { type: 'integer', example: 60 },
  } satisfies HeaderObject,
};
