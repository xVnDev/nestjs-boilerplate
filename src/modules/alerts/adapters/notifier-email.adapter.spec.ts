/**
 * @file Conformance + unit spec for email notifier adapter.
 */

import { describe, expect, it, vi } from 'vitest';
import { AlertMessage } from '../domain/alert-message.js';
import { NotifierEmailAdapter } from './notifier-email.adapter.js';
import { runNotifierConformance } from './notifier.conformance-harness.js';

const config = { enabled: true, to: 'ops@example.test', locale: 'en' };

describe('NotifierEmailAdapter', () => {
  runNotifierConformance('email', {
    create: () =>
      new NotifierEmailAdapter(
        { enqueueMail: vi.fn().mockResolvedValue({ id: 'job-1' }) },
        config,
      ),
  });

  it('enqueues mail via producer (no sync send)', async () => {
    const enqueueMail = vi.fn().mockResolvedValue({ id: 'job-42' });
    const adapter = new NotifierEmailAdapter({ enqueueMail }, config);

    const result = await adapter.send(
      new AlertMessage({
        severity: 'critical',
        title: 'DB down',
        body: 'Primary unavailable',
      }),
    );

    expect(result).toEqual({ ok: true, channel: 'email', id: 'job-42' });
    expect(enqueueMail).toHaveBeenCalledTimes(1);
    expect(enqueueMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'ops@example.test',
        subject: '[CRITICAL] DB down',
        template: 'alert-email',
        locale: 'en',
        context: {
          severity: 'critical',
          title: 'DB down',
          body: 'Primary unavailable',
        },
      }),
    );
    expect(String(enqueueMail.mock.calls[0]?.[0]?.text)).toContain(
      'Primary unavailable',
    );
  });

  it('returns config error when recipient missing', async () => {
    const enqueueMail = vi.fn();
    const adapter = new NotifierEmailAdapter(
      { enqueueMail },
      { ...config, to: undefined },
    );

    const result = await adapter.send(
      new AlertMessage({ severity: 'info', title: 'T', body: 'B' }),
    );

    expect(result).toEqual({
      ok: false,
      channel: 'email',
      error: 'Email notifier is not configured',
      retryable: false,
    });
    expect(enqueueMail).not.toHaveBeenCalled();
  });

  it('normalizes enqueue failure', async () => {
    const enqueueMail = vi.fn().mockRejectedValue(new Error('queue down'));
    const adapter = new NotifierEmailAdapter({ enqueueMail }, config);

    const result = await adapter.send(
      new AlertMessage({ severity: 'error', title: 'T', body: 'B' }),
    );

    expect(result).toEqual({
      ok: false,
      channel: 'email',
      error: 'Email delivery failed',
      retryable: true,
    });
  });

  it('renders template content without PII placeholders', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const tpl = fs.readFileSync(
      path.join(
        process.cwd(),
        'src/modules/alerts/interfaces/templates/alert-email.hbs',
      ),
      'utf8',
    );
    expect(tpl).toContain('{{severity}}');
    expect(tpl).toContain('{{title}}');
    expect(tpl).toContain('{{body}}');
    expect(tpl.toLowerCase()).not.toContain('emailaddress');
    expect(tpl.toLowerCase()).not.toContain('password');
    expect(tpl.toLowerCase()).not.toContain('token');
  });
});
