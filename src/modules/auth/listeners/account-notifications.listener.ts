import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { UsersRepository } from '../../users/users.repository.js';
import {
  SECURITY_EVENT,
  SecurityEventType,
  type SecurityEvent,
} from '../events/security-events.js';
import { SecurityNotificationsService } from '../services/security-notifications.service.js';

/**
 * Mails the account about the changes an attacker would make.
 *
 * The flows publish security events and never wait for mail: this listener
 * resolves the account, when the event does not carry its address, and asks
 * `SecurityNotificationsService` to send the notice. The event emitter catches
 * a listener error, so a mail or database failure never reaches the request.
 */
@Injectable()
export class AccountNotificationsListener {
  constructor(
    private readonly users: UsersRepository,
    private readonly notifications: SecurityNotificationsService,
  ) {}

  @OnEvent(SECURITY_EVENT)
  async handle(event: SecurityEvent): Promise<void> {
    switch (event.type) {
      case SecurityEventType.passwordChanged:
      case SecurityEventType.passwordReset:
        await this.afterPasswordChange(event.userId);
        return;
      case SecurityEventType.emailChanged:
        await this.afterEmailChange(event);
        return;
      case SecurityEventType.apiKeyCreated:
        await this.afterApiKeyCreated(event);
        return;
      case SecurityEventType.signInFailed:
        await this.afterSignInFailure(event);
        return;
    }
  }

  private async afterPasswordChange(userId?: string | null): Promise<void> {
    const user = userId ? await this.users.findById(userId) : undefined;

    if (user) {
      await this.notifications.notifyPasswordChanged(user);
    }
  }

  private async afterEmailChange(event: SecurityEvent): Promise<void> {
    const user = event.userId
      ? await this.users.findById(event.userId)
      : undefined;

    if (user) {
      const previousEmail = event.metadata?.previousEmail;

      await this.notifications.notifyEmailChanged(
        user,
        typeof previousEmail === 'string' ? previousEmail : undefined,
      );
    }
  }

  private async afterApiKeyCreated(event: SecurityEvent): Promise<void> {
    const user = event.userId
      ? await this.users.findById(event.userId)
      : undefined;

    if (user) {
      const keyId = event.metadata?.apiKeyId;

      await this.notifications.notifyApiKeyCreated(
        user,
        typeof keyId === 'string' ? keyId : undefined,
      );
    }
  }

  /**
   * A lockout is counted against an address the event carries, and only an
   * account that exists is mailed: an attempt on an unknown address must not
   * turn the route into a way to mail strangers.
   */
  private async afterSignInFailure(event: SecurityEvent): Promise<void> {
    const metadata = event.metadata;

    if (!metadata || metadata.reason !== 'locked_out') {
      return;
    }

    const email = metadata.email;

    if (typeof email !== 'string') {
      return;
    }

    const user = await this.users.findByEmail(email);

    if (user) {
      await this.notifications.notifyAccountLocked(user);
    }
  }
}
