/**
 * @file Typed result contract for the ChangePassword use case.
 */

export type ChangePasswordResult =
  | {
      kind: 'changed';
      status: 'changed';
      type: 'changed';
    }
  | {
      kind: 'invalidCurrentPassword';
      status: 'invalidCurrentPassword';
      type: 'invalidCurrentPassword';
    };

export type ChangePasswordStatus = 'changed' | 'invalidCurrentPassword';
