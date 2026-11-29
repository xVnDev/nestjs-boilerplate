/**
 * @file Typed result contract for the ResetPassword use case.
 */

export type ResetPasswordResult =
  | {
      kind: 'success';
      status: 'success';
      type: 'success';
    }
  | {
      kind: 'invalidOrExpiredToken';
      status: 'invalidOrExpiredToken';
      type: 'invalidOrExpiredToken';
    };

export type ResetPasswordStatus = 'success' | 'invalidOrExpiredToken';
