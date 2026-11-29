/**
 * @file Forgot password use case.
 */

import { Injectable } from '@nestjs/common';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type { QueuePort } from '../../shared/ports/queue.port.js';
import type { PasswordResetTokenPort } from '../../shared/ports/password-reset-token/password-reset-token.port.js';

function isRepo(v: unknown): v is UserRepository {
  return (
    !!v && typeof (v as { findByEmail?: unknown }).findByEmail === 'function'
  );
}
function isQueue(v: unknown): v is QueuePort {
  return (
    !!v &&
    (typeof (v as { enqueue?: unknown }).enqueue === 'function' ||
      typeof (v as { produce?: unknown }).produce === 'function')
  );
}
function isResetTokens(v: unknown): v is PasswordResetTokenPort {
  return (
    !!v &&
    typeof (v as { issue?: unknown }).issue === 'function' &&
    typeof (v as { consume?: unknown }).consume === 'function'
  );
}

const RESET_TOKEN_TTL_SECONDS = 900;

@Injectable()
export class ForgotPasswordUseCase {
  private users?: UserRepository;
  private queue?: QueuePort;
  private resetTokens?: PasswordResetTokenPort;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isRepo(arg)) this.users = arg as UserRepository;
      else if (isQueue(arg)) this.queue = arg as QueuePort;
      else if (isResetTokens(arg))
        this.resetTokens = arg as PasswordResetTokenPort;
    }
  }

  private async enqueueResetMail(
    userId: string,
    email: string,
    token: string,
  ): Promise<void> {
    const q = this.queue;
    if (!q) return;
    const payload = {
      userId,
      email,
      to: email,
      token,
      ttl: RESET_TOKEN_TTL_SECONDS,
      template: 'forgot-password',
      templateKey: 'forgot-password',
      context: { token },
    };
    if (typeof (q as any).produce === 'function') {
      await (q as any).produce('mail', payload);
    } else if (typeof (q as any).enqueue === 'function') {
      await (q as any).enqueue('mail', payload);
    }
  }

  public async execute(input: unknown): Promise<{
    kind: 'sent';
    status: 'sent';
    type: 'sent';
  }> {
    const email = String(
      (input as any)?.email ?? (input as any)?.dto?.email ?? '',
    )
      .trim()
      .toLowerCase();

    const user = await this.users!.findByEmail(email);
    if (!user) {
      return { kind: 'sent', status: 'sent', type: 'sent' };
    }

    const token = await this.resetTokens!.issue(
      (user as any).id,
      RESET_TOKEN_TTL_SECONDS,
    );

    await this.enqueueResetMail((user as any).id, (user as any).email, token);

    return { kind: 'sent', status: 'sent', type: 'sent' };
  }
}
