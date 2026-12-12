import { MfaVerifyDto } from './mfa-verify.dto.js';

describe('MfaVerifyDto', () => {
  it('accepts exactly one factor', () => {
    expect(MfaVerifyDto.schema.safeParse({ code: '123456' }).success).toBe(
      true,
    );
    expect(
      MfaVerifyDto.schema.safeParse({ recoveryCode: 'recovery-code' }).success,
    ).toBe(true);
  });

  it('rejects when both or neither factor is provided', () => {
    expect(MfaVerifyDto.schema.safeParse({}).success).toBe(false);
    expect(
      MfaVerifyDto.schema.safeParse({
        code: '123456',
        recoveryCode: 'recovery-code',
      }).success,
    ).toBe(false);
  });
});
