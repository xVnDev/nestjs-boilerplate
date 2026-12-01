import { describe, expect, it, vi } from 'vitest';
import { MagicLinkTokenMemoryAdapter } from './magic-link-token.memory.adapter.js';
import { MagicLinkPurpose } from '../domain/value-objects/magic-link-token.vo.js';

describe('MagicLinkTokenMemoryAdapter', () => {
  it('instantiates', () => {
    expect(new MagicLinkTokenMemoryAdapter()).toBeDefined();
  });

  it('skips undefined/null args', () => {
    expect(new MagicLinkTokenMemoryAdapter(undefined, null)).toBeDefined();
  });

  it('accepts positional ttl', () => {
    const adapter = new MagicLinkTokenMemoryAdapter(1000) as any;
    expect(adapter.ttlMs).toBe(1000);
  });

  it('accepts options with ttlMs', () => {
    const adapter = new MagicLinkTokenMemoryAdapter({ ttlMs: 2000 }) as any;
    expect(adapter.ttlMs).toBe(2000);
  });

  it('accepts clock via now function', () => {
    const now = vi.fn(() => 5000);
    const adapter = new MagicLinkTokenMemoryAdapter({ now }) as any;
    expect(adapter.clock.now()).toBe(5000);
  });

  it('accepts clock via clock property', () => {
    const clock = { now: () => 7000 };
    const adapter = new MagicLinkTokenMemoryAdapter({ clock }) as any;
    expect(adapter.clock.now()).toBe(7000);
  });

  it('issues and finds token', async () => {
    const adapter = new MagicLinkTokenMemoryAdapter();
    const token = await adapter.issue(
      'user@example.test',
      MagicLinkPurpose.Login,
    );
    expect(typeof token).toBe('string');
    const found = await adapter.find(token);
    expect(found).not.toBeNull();
    expect(found?.subject).toBe('user@example.test');
  });

  it('consumes single-use and rejects replay', async () => {
    const adapter = new MagicLinkTokenMemoryAdapter();
    const token = await adapter.issue(
      'u2@example.test',
      MagicLinkPurpose.Login,
    );
    const first = await adapter.consume(token);
    expect(first).not.toBeNull();
    expect(first?.consumed).toBe(true);
    const second = await adapter.consume(token);
    expect(second).toBeNull();
  });

  it('find returns null after consume', async () => {
    const adapter = new MagicLinkTokenMemoryAdapter();
    const token = await adapter.issue('u@example.test', MagicLinkPurpose.Login);
    await adapter.consume(token);
    expect(await adapter.find(token)).toBeNull();
  });

  it('expires entries via fake timers (clock)', async () => {
    let now = 0;
    const clock = { now: () => now };
    const adapter = new MagicLinkTokenMemoryAdapter({ ttlMs: 10, clock });
    const token = await adapter.issue(
      'exp@example.test',
      MagicLinkPurpose.Login,
    );
    now = 20;
    expect(await adapter.find(token)).toBeNull();
    expect(await adapter.consume(token)).toBeNull();
  });

  it('rejects malformed token', async () => {
    const adapter = new MagicLinkTokenMemoryAdapter();
    expect(await adapter.find('nope')).toBeNull();
    expect(await adapter.consume('nope')).toBeNull();
  });

  it('supports VerifyEmail purpose', async () => {
    const adapter = new MagicLinkTokenMemoryAdapter();
    const token = await adapter.issue(
      've@example.test',
      MagicLinkPurpose.VerifyEmail,
    );
    const found = await adapter.find(token);
    expect(found?.purpose).toBe(MagicLinkPurpose.VerifyEmail);
  });

  it('handles Date clock', async () => {
    const clock = { now: () => new Date(1000) };
    const adapter = new MagicLinkTokenMemoryAdapter({ ttlMs: 10, clock });
    const token = await adapter.issue('d@example.test', MagicLinkPurpose.Login);
    expect(await adapter.find(token)).not.toBeNull();
  });

  it('exports alias', async () => {
    const mod = await import('./magic-link-token.memory.adapter.js');
    expect(mod.MemoryMagicLinkTokenAdapter).toBeDefined();
  });
});
