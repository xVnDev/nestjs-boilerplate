import { ApiErrorDto } from './api-error.dto.js';

const error = {
  statusCode: 400,
  errorCode: 'password_policy_violation',
  message: 'The password does not meet the policy',
  requestId: '018f5b0c-6a3f-7c2a-9f4e-1f3c2d4b5a69',
};

describe('ApiErrorDto', () => {
  it('accepts an envelope without details', () => {
    expect(ApiErrorDto.schema.safeParse(error).success).toBe(true);
  });

  it('accepts one detail per refused field', () => {
    expect(
      ApiErrorDto.schema.safeParse({
        ...error,
        details: [
          {
            field: 'password',
            code: 'auth.password.tooShort',
            params: { min: 12 },
          },
          { field: 'email', code: 'validation.email.invalid' },
        ],
      }).success,
    ).toBe(true);
  });

  it.each([
    ['a missing request id', { ...error, requestId: undefined }],
    ['a status under 400', { ...error, statusCode: 200 }],
    ['a non-integer status', { ...error, statusCode: 400.5 }],
    ['a detail without a field', { ...error, details: [{ code: 'x' }] }],
    ['a detail without a code', { ...error, details: [{ field: 'email' }] }],
  ])('rejects %s', (_name, body) => {
    expect(ApiErrorDto.schema.safeParse(body).success).toBe(false);
  });
});
