import type { JsonI18nLoader } from '@nestjs/i18n';
import type { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { I18nContext, I18nModule } from '@nestjs/i18n';
import { LocalizedZodValidationPipe } from '../../../common/pipes/localized-zod-validation.pipe.js';
import { i18nOptions } from '../../../config/i18n.config.js';
import { ChangePasswordDto } from './change-password.dto.js';
import { DeleteAccountDto } from './delete-account.dto.js';
import { EmailVerificationDto } from './email-verification.dto.js';
import {
  HandoffExchangeDto,
  MagicLinkCodeDto,
  MagicLinkConsumeDto,
  MagicLinkHandOffDto,
  MagicLinkRequestDto,
} from './magic-link.dto.js';
import { MfaCodeDto } from './mfa-code.dto.js';
import { MfaVerifyDto } from './mfa-verify.dto.js';
import {
  PasskeyAuthenticationDto,
  PasskeyRegistrationDto,
} from './passkey.dto.js';
import { PasswordResetDto } from './password-reset.dto.js';
import { RefreshTokenDto } from './refresh-token.dto.js';
import { RevokeTokenDto } from './revoke-token.dto.js';
import { SignInDto } from './sign-in.dto.js';
import { SignUpDto } from './sign-up.dto.js';

const email = 'user@example.com';
const password = 'correct horse battery staple';

/** One refused body and the details the pipe must answer with. */
interface Refusal {
  readonly name: string;
  readonly dto: Type<unknown>;
  readonly body: unknown;
  readonly details: readonly {
    readonly field: string;
    readonly code: string;
  }[];
}

const refusals: readonly Refusal[] = [
  {
    name: 'a malformed sign-up email',
    dto: SignUpDto,
    body: { email: 'not-an-email', password },
    details: [{ field: 'email', code: 'validation.email.invalid' }],
  },
  {
    name: 'a sign-up without an email',
    dto: SignUpDto,
    body: { password },
    details: [{ field: 'email', code: 'validation.invalid_type' }],
  },
  {
    name: 'a short sign-up password',
    dto: SignUpDto,
    body: { email, password: 'short' },
    details: [{ field: 'password', code: 'validation.too_small.string' }],
  },
  {
    name: 'a long sign-up password',
    dto: SignUpDto,
    body: { email, password: 'a'.repeat(129) },
    details: [{ field: 'password', code: 'validation.too_big.string' }],
  },
  {
    name: 'a blank sign-in code',
    dto: SignInDto,
    body: { email, password, code: '   ' },
    details: [{ field: 'code', code: 'validation.too_small.string' }],
  },
  {
    name: 'a long sign-in code',
    dto: SignInDto,
    body: { email, password, code: 'a'.repeat(33) },
    details: [{ field: 'code', code: 'validation.too_big.string' }],
  },
  {
    name: 'a long sign-in recovery code',
    dto: SignInDto,
    body: { email, password, recoveryCode: 'a'.repeat(65) },
    details: [{ field: 'recoveryCode', code: 'validation.too_big.string' }],
  },
  {
    name: 'neither MFA factor',
    dto: MfaVerifyDto,
    body: {},
    details: [{ field: '$', code: 'validation.mfa.codeOrRecovery' }],
  },
  {
    name: 'both MFA factors',
    dto: MfaVerifyDto,
    body: { code: '123456', recoveryCode: 'recovery-code' },
    details: [{ field: '$', code: 'validation.mfa.codeOrRecovery' }],
  },
  {
    name: 'a long MFA code',
    dto: MfaCodeDto,
    body: { code: 'a'.repeat(33) },
    details: [{ field: 'code', code: 'validation.too_big.string' }],
  },
  {
    name: 'a blank current password',
    dto: ChangePasswordDto,
    body: { currentPassword: '', newPassword: password },
    details: [
      { field: 'currentPassword', code: 'validation.too_small.string' },
    ],
  },
  {
    name: 'a missing new password',
    dto: ChangePasswordDto,
    body: { currentPassword: password },
    details: [{ field: 'newPassword', code: 'validation.invalid_type' }],
  },
  {
    name: 'a missing reset token',
    dto: PasswordResetDto,
    body: { password },
    details: [{ field: 'token', code: 'validation.invalid_type' }],
  },
  {
    name: 'a long verification token',
    dto: EmailVerificationDto,
    body: { token: 'a'.repeat(513) },
    details: [{ field: 'token', code: 'validation.too_big.string' }],
  },
  {
    name: 'a missing refresh token',
    dto: RefreshTokenDto,
    body: {},
    details: [{ field: 'refreshToken', code: 'validation.invalid_type' }],
  },
  {
    name: 'a blank revoked token',
    dto: RevokeTokenDto,
    body: { refreshToken: '' },
    details: [{ field: 'refreshToken', code: 'validation.too_small.string' }],
  },
  {
    name: 'a passkey without an id',
    dto: PasskeyRegistrationDto,
    body: {
      rawId: 'raw',
      type: 'public-key',
      response: { clientDataJSON: 'json', attestationObject: 'object' },
    },
    details: [{ field: 'id', code: 'validation.invalid_type' }],
  },
  {
    name: 'a passkey of another type',
    dto: PasskeyAuthenticationDto,
    body: {
      id: 'id',
      rawId: 'raw',
      type: 'password',
      response: {
        clientDataJSON: 'json',
        authenticatorData: 'data',
        signature: 'signature',
      },
    },
    details: [{ field: 'type', code: 'validation.invalid_value' }],
  },
  {
    name: 'a malformed magic-link email',
    dto: MagicLinkRequestDto,
    body: { email: 'not-an-email' },
    details: [{ field: 'email', code: 'validation.email.invalid' }],
  },
  {
    name: 'a malformed handoff redirect URI',
    dto: MagicLinkRequestDto,
    body: {
      email,
      handoff: { redirectUri: 'not-a-url', codeChallenge: 'challenge' },
    },
    details: [{ field: 'handoff.redirectUri', code: 'validation.url.invalid' }],
  },
  {
    name: 'a blank magic-link code',
    dto: MagicLinkCodeDto,
    body: { email, code: '   ' },
    details: [{ field: 'code', code: 'validation.too_small.string' }],
  },
  {
    name: 'a blank magic-link consume token',
    dto: MagicLinkConsumeDto,
    body: { token: '' },
    details: [{ field: 'token', code: 'validation.too_small.string' }],
  },
  {
    name: 'a malformed handoff URL',
    dto: MagicLinkHandOffDto,
    body: { token: 'token', redirectUri: 'nope', codeChallenge: 'challenge' },
    details: [{ field: 'redirectUri', code: 'validation.url.invalid' }],
  },
  {
    name: 'a handoff exchange without a verifier',
    dto: HandoffExchangeDto,
    body: { code: 'code' },
    details: [{ field: 'codeVerifier', code: 'validation.invalid_type' }],
  },
  {
    name: 'a blank handoff second factor',
    dto: HandoffExchangeDto,
    body: {
      code: 'code',
      codeVerifier: 'verifier',
      secondFactor: { code: '   ' },
    },
    details: [
      { field: 'secondFactor.code', code: 'validation.too_small.string' },
    ],
  },
  {
    name: 'an account deletion without a password',
    dto: DeleteAccountDto,
    body: { confirmation: 'DELETE' },
    details: [{ field: 'password', code: 'validation.invalid_type' }],
  },
  {
    name: 'an account deletion with a blank password',
    dto: DeleteAccountDto,
    body: { password: '', confirmation: 'DELETE' },
    details: [{ field: 'password', code: 'validation.too_small.string' }],
  },
  {
    name: 'an account deletion without the confirmation word',
    dto: DeleteAccountDto,
    body: { password },
    details: [{ field: 'confirmation', code: 'validation.invalid_type' }],
  },
  {
    name: 'an account deletion with the wrong confirmation word',
    dto: DeleteAccountDto,
    body: { password, confirmation: 'delete' },
    details: [{ field: 'confirmation', code: 'validation.invalid_value' }],
  },
  {
    name: 'an account deletion with an extra field',
    dto: DeleteAccountDto,
    body: { password, confirmation: 'DELETE', reason: 'moving on' },
    details: [{ field: '$', code: 'validation.unrecognized_keys' }],
  },
  {
    name: 'a long passkey attestation',
    dto: PasskeyRegistrationDto,
    body: {
      id: 'id',
      rawId: 'raw',
      type: 'public-key',
      response: {
        clientDataJSON: 'json',
        attestationObject: 'a'.repeat(65_537),
      },
    },
    details: [
      {
        field: 'response.attestationObject',
        code: 'validation.too_big.string',
      },
    ],
  },
  {
    name: 'an unknown sign-up field',
    dto: SignUpDto,
    body: { email, password, admin: true },
    details: [{ field: '$', code: 'validation.unrecognized_keys' }],
  },
  {
    name: 'a long magic-link redirect target',
    dto: MagicLinkRequestDto,
    body: { email, redirectTo: 'a'.repeat(2049) },
    details: [{ field: 'redirectTo', code: 'validation.too_big.string' }],
  },
  {
    name: 'a long magic-link handoff challenge',
    dto: MagicLinkRequestDto,
    body: {
      email,
      handoff: {
        redirectUri: 'https://app.example.com/callback',
        codeChallenge: 'a'.repeat(129),
      },
    },
    details: [
      { field: 'handoff.codeChallenge', code: 'validation.too_big.string' },
    ],
  },
  {
    name: 'a long handoff exchange verifier',
    dto: HandoffExchangeDto,
    body: { code: 'code', codeVerifier: 'a'.repeat(129) },
    details: [{ field: 'codeVerifier', code: 'validation.too_big.string' }],
  },
  {
    name: 'a long magic-link consume token',
    dto: MagicLinkConsumeDto,
    body: { token: 'a'.repeat(513) },
    details: [{ field: 'token', code: 'validation.too_big.string' }],
  },
];

const errorBody = (
  error: unknown,
): { message: string; details: { field: string; code: string }[] } =>
  (error as { getResponse: () => unknown }).getResponse() as {
    message: string;
    details: { field: string; code: string }[];
  };

async function refusal(
  pipe: LocalizedZodValidationPipe,
  dto: Type<unknown>,
  body: unknown,
): Promise<ReturnType<typeof errorBody>> {
  try {
    await pipe.transform(body, { type: 'body', metatype: dto });
  } catch (error) {
    return errorBody(error);
  }

  throw new Error(`expected ${dto.name} to refuse the body`);
}

/** The value at a dot-separated path of a catalog, if it is a string. */
function catalogMessage(catalog: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, segment) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[segment]
          : undefined,
      catalog,
    );
}

describe('auth DTO validation keys', () => {
  let pipe: LocalizedZodValidationPipe;
  let context: I18nContext;
  let catalogs: Record<string, Record<string, unknown>>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [I18nModule.forRoot(i18nOptions())],
      providers: [LocalizedZodValidationPipe],
    }).compile();

    pipe = moduleRef.get(LocalizedZodValidationPipe);
    context = moduleRef.get(I18nContext);
    catalogs = (await (
      i18nOptions().loader as JsonI18nLoader
    ).load()) as Record<string, Record<string, unknown>>;
  });

  it.each(refusals)(
    'answers a translated envelope for $name',
    async ({ dto, body, details }) => {
      const response = await context.run('vi', () => refusal(pipe, dto, body));

      expect(response.message).toBe('Yêu cầu không hợp lệ');
      expect(
        response.details.map(({ field, code }) => ({ field, code })),
      ).toEqual(details);
    },
  );

  it('keeps every catalog key it names in all three locales', () => {
    const keys = new Set(
      refusals.flatMap(({ details }) => details.map(({ code }) => code)),
    );

    for (const key of [...keys, 'validation.failed']) {
      const path = key.slice('validation.'.length);
      for (const locale of ['en', 'pl', 'vi']) {
        expect(
          catalogMessage(catalogs[locale].validation, path),
          `${locale}: ${key}`,
        ).toBeTypeOf('string');
      }
    }
  });
});
