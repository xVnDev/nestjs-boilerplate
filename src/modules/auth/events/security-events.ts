import { Logger } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';

/**
 * The in-process channel every security event travels on.
 *
 * The payload names the event itself, so one listener records them all and a
 * later step can add a second listener without touching the flows.
 */
export const SECURITY_EVENT = 'auth.security';

/**
 * The stable names the audit trail and its listeners key on.
 *
 * A name is never renamed once a flow emits it: dashboards, alerts and the
 * retention rules all match on it. New behaviour gets a new name.
 */
export const SecurityEventType = {
  signInSucceeded: 'auth.sign_in.succeeded',
  signInFailed: 'auth.sign_in.failed',
  signOut: 'auth.sign_out',
  signOutEverywhere: 'auth.sign_out_everywhere',
  passwordChanged: 'auth.password.changed',
  passwordReset: 'auth.password.reset',
  emailChanged: 'auth.email.changed',
  mfaEnrollmentStarted: 'auth.mfa.enrollment_started',
  mfaEnrolled: 'auth.mfa.enrolled',
  mfaEnrollmentFailed: 'auth.mfa.enrollment_failed',
  mfaVerified: 'auth.mfa.verified',
  mfaVerificationFailed: 'auth.mfa.verification_failed',
  mfaDisabled: 'auth.mfa.disabled',
  apiKeyCreated: 'auth.api_key.created',
  apiKeyRevoked: 'auth.api_key.revoked',
  rolesChanged: 'auth.roles.changed',
  accountDisabled: 'auth.account.disabled',
  accountDeleted: 'auth.account.deleted',
} as const;

export type SecurityEventType =
  (typeof SecurityEventType)[keyof typeof SecurityEventType];

/** One security-relevant thing that happened. */
export interface SecurityEvent {
  type: SecurityEventType;
  /** The account the event is about, when there is one. */
  userId?: string | null;
  /** The client address, when the flow had a request. */
  ip?: string | null;
  /** The client user agent, when the flow had a request. */
  userAgent?: string | null;
  /** Event details. Never a password, a token or a hash. */
  metadata?: Record<string, unknown> | null;
}

/** What a request says about the client, as far as the audit needs it. */
export interface ClientDetails {
  ip: string | null;
  userAgent: string | null;
}

/** The client address and user agent of a request, when it has them. */
export const clientDetails = (request?: {
  ip?: string;
  headers?: { 'user-agent'?: string };
}): ClientDetails => ({
  ip: request?.ip ?? null,
  userAgent: request?.headers?.['user-agent'] ?? null,
});

const logger = new Logger('SecurityEvents');

/**
 * Hands one event to the in-process bus and never fails the request.
 *
 * A listener writes the audit row, so a broken listener must not turn a
 * successful sign-in into a `500`. The failure is logged, without the event
 * payload, and the request continues.
 */
export const emitSecurityEvent = (
  events: Pick<EventEmitter2, 'emit'>,
  event: SecurityEvent,
): void => {
  try {
    events.emit(SECURITY_EVENT, event);
  } catch (error) {
    logger.error(
      'A security event listener failed',
      error instanceof Error ? error.stack : String(error),
    );
  }
};
