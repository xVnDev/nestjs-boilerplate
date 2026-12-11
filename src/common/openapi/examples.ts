import { Faker, base, en } from '@faker-js/faker';

/**
 * One seeded faker for every example the OpenAPI documents show, so a schema
 * change does not move the examples around and a build is reproducible.
 */
const faker = new Faker({ locale: [en, base] });
faker.seed(20_260_101);

const now = new Date('2026-01-01T00:00:00.000Z');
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
  userId: faker.string.uuid(),
  email: faker.internet
    .email({ provider: 'example.com', allowSpecialCharacters: false })
    .toLowerCase(),
  password: faker.internet.password({ length: 16, memorable: true }),
  token: faker.string.alphanumeric(64),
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
  sent: true,
};
