import { describe, expect, it, vi } from 'vitest';
import { OtpNotifierMailAdapter } from './otp-notifier.mail.adapter.js';

describe('OtpNotifierMailAdapter', () => {
  it('sends via mail port', async () => {
    const mail = { send: vi.fn(async () => undefined) };
    const adapter = new OtpNotifierMailAdapter(mail as any);
    await adapter.send('user@example.test', '123456', 'login' as any);
    expect(mail.send).toHaveBeenCalled();
  });
});
