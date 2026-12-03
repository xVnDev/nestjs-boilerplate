/**
 * @file Redaction rules for audit metadata.
 *
 * Audit records must never contain passwords, tokens, codes, emails or raw IP
 * addresses. Both key names and string values are checked so sensitive data
 * placed under a harmless-looking key cannot leak into the audit log.
 */

/** Replacement used for every redacted key or value. */
export const REDACTED = '[REDACTED]';

const SENSITIVE_KEY =
  /pass(word|wd)?|token|secret|code|otp|email|e-mail|ip|address|authorization|cookie|credential|recovery|api[-_]?key|private[-_]?key|public[-_]?key/i;
const EMAIL_VALUE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const IP_VALUE =
  /(?:\d{1,3}\.){3}\d{1,3}|(?:[a-f0-9]{1,4}:){2,}[a-f0-9:]{1,4}/i;

function redactString(value: string): string {
  return EMAIL_VALUE.test(value) || IP_VALUE.test(value) ? REDACTED : value;
}

function redactValue(value: unknown): unknown {
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map(redactValue);
  if (value !== null && typeof value === 'object') {
    return redactAuditMetadata(value as Record<string, unknown>);
  }
  return value;
}

/**
 * Produces a copy of `metadata` with secrets and PII removed.
 *
 * @param metadata - Structured metadata supplied by a caller.
 * @returns A redacted copy safe to attach to an audit event.
 */
export function redactAuditMetadata(
  metadata: Record<string, unknown> = {},
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_KEY.test(key)) {
      result[key] = REDACTED;
    } else {
      result[key] = redactValue(value);
    }
  }
  return result;
}
