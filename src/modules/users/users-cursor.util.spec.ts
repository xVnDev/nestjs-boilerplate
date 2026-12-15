import { randomUUID } from 'node:crypto';
import {
  decodeUsersCursor,
  encodeUsersCursor,
  maxUsersCursorLength,
} from './users-cursor.util.js';

const id = '019b0f6e-6b3a-7c1e-9e0a-1b2c3d4e5f60';
const createdAt = new Date('2026-12-14T09:30:00.000Z');

describe('users cursor', () => {
  it('round-trips the time and the id of the last account', () => {
    const cursor = encodeUsersCursor({ createdAt, id });

    expect(decodeUsersCursor(cursor)).toEqual({ createdAt, id });
  });

  it('does not look like a row: it is base64url, not the time and id', () => {
    const cursor = encodeUsersCursor({ createdAt, id });

    expect(cursor).not.toContain('|');
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('refuses a token this module did not write', () => {
    expect(decodeUsersCursor('')).toBeUndefined();
    expect(decodeUsersCursor('not-a-cursor')).toBeUndefined();
    expect(
      decodeUsersCursor(
        Buffer.from(`${createdAt.toISOString()}|missing`, 'utf8').toString(
          'base64url',
        ),
      ),
    ).toBeUndefined();
  });

  it('refuses a token whose time is not a time', () => {
    const cursor = Buffer.from(`not-a-date|${id}`, 'utf8').toString(
      'base64url',
    );

    expect(decodeUsersCursor(cursor)).toBeUndefined();
  });

  it('refuses a token that is not in its canonical form', () => {
    const cursor = Buffer.from(`2026-12-14|${id}`, 'utf8').toString(
      'base64url',
    );

    expect(decodeUsersCursor(cursor)).toBeUndefined();
  });

  it('refuses a token longer than the route accepts', () => {
    expect(decodeUsersCursor('a'.repeat(maxUsersCursorLength + 1))).toBe(
      undefined,
    );
  });

  it('keeps a random id', () => {
    const value = randomUUID();
    const cursor = encodeUsersCursor({ createdAt, id: value });

    expect(decodeUsersCursor(cursor)).toEqual({ createdAt, id: value });
  });
});
