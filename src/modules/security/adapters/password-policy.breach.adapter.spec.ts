/**
 * @file Breach-list password policy adapter spec.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { definePasswordPolicyConformance } from '../password-policy.conformance-spec.js';
import { PasswordPolicyBreachAdapter } from './password-policy.breach.adapter.js';

const originalFetch = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    text: async () => '',
  }) as any;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

definePasswordPolicyConformance([
  {
    name: 'breach',
    create: () => new PasswordPolicyBreachAdapter(),
  },
]);

describe('PasswordPolicyBreachAdapter extra', () => {
  it('sends only a 5-char hash prefix', async () => {
    const client = { get: vi.fn().mockResolvedValue('') };
    const adapter = new PasswordPolicyBreachAdapter(
      { breachApiBaseUrl: 'https://example.com/range', breachApiToken: 'tok' },
      client as any,
    );
    await adapter.check('Str0ng!Passw0rd-12345');
    expect(client.get).toHaveBeenCalled();
    const url = client.get.mock.calls[0][0] as string;
    expect(url).toMatch(/\/[0-9A-F]{5}$/);
  });

  it('fails closed on network error', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('boom')) as any;
    const adapter = new PasswordPolicyBreachAdapter();
    const result = await adapter.check('Str0ng!Passw0rd-12345');
    expect(result.ok).toBe(false);
    expect(result.reasons).toContain('unavailable');
  });

  it('detects a breached hash', async () => {
    const hash = (await import('node:crypto'))
      .createHash('sha1')
      .update('password')
      .digest('hex')
      .toUpperCase();
    const suffix = hash.slice(5);
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => `${suffix}:1`,
    }) as any;
    const adapter = new PasswordPolicyBreachAdapter();
    const result = await adapter.check('password');
    expect(result.reasons).toContain('breached');
  });
});
describe('PasswordPolicyBreachAdapter extra2', () => {
  it('constructs from an http client', async () => {
    const client = { get: vi.fn().mockResolvedValue('') };
    const adapter = new PasswordPolicyBreachAdapter(client as any);
    const res = await adapter.check('Str0ng!Passw0rd-12345');
    expect(res).toBeDefined();
  });

  it('constructs from a base url string', async () => {
    const client = { get: vi.fn().mockResolvedValue('') };
    const adapter = new PasswordPolicyBreachAdapter(
      'https://example.com/range',
      client as any,
    );
    const res = await adapter.check('Str0ng!Passw0rd-12345');
    expect(res).toBeDefined();
  });

  it('uses request method when get is absent', async () => {
    const client = { request: vi.fn().mockResolvedValue('') };
    const adapter = new PasswordPolicyBreachAdapter(client as any);
    const res = await adapter.check('Str0ng!Passw0rd-12345');
    expect(res).toBeDefined();
    expect(client.request).toHaveBeenCalled();
  });

  it('fails closed on non-ok http response', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => '',
    }) as any;
    const adapter = new PasswordPolicyBreachAdapter();
    const res = await adapter.check('Str0ng!Passw0rd-12345');
    expect(res.reasons).toContain('unavailable');
  });
});
