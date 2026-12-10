import { accountEmail, normalizeEmail } from './account-email.util.js';

describe('normalizeEmail', () => {
  it('trims, lowercases and normalizes the address', () => {
    expect(normalizeEmail('  AdA@ExAmple.COM ')).toBe('ada@example.com');
    expect(normalizeEmail('e\u0301@example.com')).toBe('\u00e9@example.com');
  });
});

describe('accountEmail', () => {
  it('reads the address a sign-in body carries', () => {
    expect(accountEmail({ body: { email: ' Ada@Example.com ' } })).toBe(
      'ada@example.com',
    );
  });

  it('has no account key without an address in the body', () => {
    expect(accountEmail({})).toBeUndefined();
    expect(accountEmail({ body: undefined })).toBeUndefined();
    expect(accountEmail({ body: 'ada@example.com' })).toBeUndefined();
    expect(accountEmail({ body: null as unknown })).toBeUndefined();
    expect(accountEmail({ body: { email: 42 } })).toBeUndefined();
    expect(accountEmail({ body: { email: '   ' } })).toBeUndefined();
  });
});
