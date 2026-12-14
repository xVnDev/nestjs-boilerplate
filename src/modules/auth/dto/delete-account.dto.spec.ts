import {
  DeleteAccountDto,
  deleteAccountConfirmation,
} from './delete-account.dto.js';

const body = {
  password: 'correct horse battery staple',
  confirmation: deleteAccountConfirmation,
};

describe('DeleteAccountDto', () => {
  it('accepts the password and the confirmation word', () => {
    expect(DeleteAccountDto.schema.safeParse(body).success).toBe(true);
  });

  it('accepts the confirmation only as the word it documents', () => {
    for (const confirmation of ['delete', 'DELETE ', 'yes', true]) {
      expect(
        DeleteAccountDto.schema.safeParse({ ...body, confirmation }).success,
      ).toBe(false);
    }
  });

  it('requires a password and a confirmation', () => {
    for (const field of ['password', 'confirmation'] as const) {
      const { [field]: _omitted, ...rest } = body;

      expect(DeleteAccountDto.schema.safeParse(rest).success).toBe(false);
    }
  });

  it('bounds the password length', () => {
    expect(
      DeleteAccountDto.schema.safeParse({ ...body, password: '' }).success,
    ).toBe(false);
    expect(
      DeleteAccountDto.schema.safeParse({ ...body, password: 'a'.repeat(129) })
        .success,
    ).toBe(false);
  });

  it('refuses a field this route does not accept', () => {
    expect(
      DeleteAccountDto.schema.safeParse({ ...body, reason: 'moving on' })
        .success,
    ).toBe(false);
  });
});
