import {
  AuthenticationStorage,
  InMemoryMfaStore,
  MfaService,
} from '@nestjs/authentication';

const options = {
  mfa: {
    encryption: { keys: ['a'.repeat(32)] },
    issuer: 'test-app',
    window: 1,
    maxAttempts: 5,
    lockoutWindow: '15m',
    recoveryCodes: 2,
  },
} as const;

const make = () => {
  const storage = new AuthenticationStorage();
  storage.registerSource({ mfa: new InMemoryMfaStore() });
  const service = new MfaService(storage as never, options as never);
  return { service, storage };
};

// deterministic TOTP helper using the same algorithm via service internals is hard;
// instead verify behavior through service public API by generating a code from secret.
import { createHmac } from 'node:crypto';

function base32Decode(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = input
    .toUpperCase()
    .replace(/=+$/g, '')
    .replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | alphabet.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function hotp(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1_000_000;
  return String(code).padStart(6, '0');
}

function totp(secret: string, now = Date.now()): string {
  return hotp(secret, Math.floor(now / 1000 / 30));
}

describe('MFA flow (TOTP)', () => {
  it('enrolls, confirms, verifies, and supports sign-in step-up code', async () => {
    const { service } = make();
    const enrollment = await service.enroll('user-1', 'ada@example.com');
    expect(enrollment.secret).toBeTruthy();
    expect(enrollment.uri).toContain('otpauth://totp/');

    const code = totp(enrollment.secret);
    await expect(service.confirm('user-1', code)).resolves.toBe(true);
    await expect(service.isEnrolled('user-1')).resolves.toBe(true);

    // next window code verifies
    const code2 = totp(enrollment.secret, Date.now() + 30_000);
    await expect(service.verifyTotp('user-1', code2)).resolves.toBe(true);
  });

  it('locks after 5 wrong codes', async () => {
    const { service } = make();
    const enrollment = await service.enroll('user-2', 'ada@example.com');
    await service.confirm('user-2', totp(enrollment.secret));

    for (let i = 0; i < 5; i++) {
      await expect(service.verifyTotp('user-2', '000000')).resolves.toBe(false);
    }

    // even a valid code is refused while locked out
    const valid = totp(enrollment.secret, Date.now() + 60_000);
    await expect(service.verifyTotp('user-2', valid)).resolves.toBe(false);
  });

  it('uses a recovery code only once', async () => {
    const { service } = make();
    const enrollment = await service.enroll('user-3', 'ada@example.com');
    await service.confirm('user-3', totp(enrollment.secret));

    const codes = await service.generateRecoveryCodes('user-3');
    expect(codes).toHaveLength(2);

    await expect(service.verifyRecoveryCode('user-3', codes[0])).resolves.toBe(
      true,
    );
    await expect(service.verifyRecoveryCode('user-3', codes[0])).resolves.toBe(
      false,
    );
    await expect(service.verifyRecoveryCode('user-3', codes[1])).resolves.toBe(
      true,
    );
  });
});
