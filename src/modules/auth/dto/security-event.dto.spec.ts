import {
  SecurityEventDto,
  SecurityEventsResponseDto,
} from './security-event.dto.js';

const event = {
  id: '019b0f6e-6b3a-7c1e-9e0a-1b2c3d4e5f60',
  userId: '019b0f6e-6b3a-7c1e-9e0a-1b2c3d4e5f61',
  type: 'auth.sign_in.succeeded',
  ip: '203.0.113.7',
  userAgent: 'vitest',
  metadata: { method: 'password' },
  createdAt: '2026-12-14T09:30:00.000Z',
};

describe('SecurityEventDto', () => {
  it('describes one event', () => {
    expect(SecurityEventDto.schema.safeParse(event).success).toBe(true);
  });

  it('accepts an event with no account, client or details', () => {
    expect(
      SecurityEventDto.schema.safeParse({
        ...event,
        userId: null,
        ip: null,
        userAgent: null,
        metadata: null,
      }).success,
    ).toBe(true);
  });

  it('requires the id, the type and the time', () => {
    for (const field of ['id', 'type', 'createdAt'] as const) {
      const { [field]: _omitted, ...rest } = event;

      expect(SecurityEventDto.schema.safeParse(rest).success).toBe(false);
    }
  });

  it('refuses a time that is not ISO 8601', () => {
    expect(
      SecurityEventDto.schema.safeParse({ ...event, createdAt: 'yesterday' })
        .success,
    ).toBe(false);
  });

  it('refuses details that are not an object', () => {
    expect(
      SecurityEventDto.schema.safeParse({ ...event, metadata: ['method'] })
        .success,
    ).toBe(false);
  });

  it('describes the history as a list of events', () => {
    expect(
      SecurityEventsResponseDto.schema.safeParse({ events: [event] }).success,
    ).toBe(true);
    expect(SecurityEventsResponseDto.schema.safeParse({}).success).toBe(false);
  });
});
