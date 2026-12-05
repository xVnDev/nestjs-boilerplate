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
  /password|passwd|pass|token|secret|code|otp|e-mail|email|ip|address|authorization|cookie|credential|recovery|api[_-]?key|private[_-]?key|public[_-]?key/i;

function isDigitCode(code: number): boolean {
  return code >= 48 && code <= 57;
}

function hasIpv4Value(value: string): boolean {
  // Linear scan for dotted-quad shape (conservative; prefer redaction).
  let digits = 0;
  let groups = 0;
  for (let i = 0; i <= value.length; i++) {
    const code = i < value.length ? value.charCodeAt(i) : -1;
    if (isDigitCode(code)) {
      digits++;
      continue;
    }
    if (code === 46 /* . */ && digits > 0 && digits <= 3) {
      groups++;
      if (groups === 3) {
        let tail = 0;
        let j = i + 1;
        while (j < value.length && isDigitCode(value.charCodeAt(j))) {
          tail++;
          j++;
        }
        if (tail >= 1) return true;
      }
      digits = 0;
      continue;
    }
    groups = 0;
    digits = 0;
  }
  return false;
}

function looksLikeEmailToken(value: string, start: number, end: number): boolean {
  let at = -1;
  let dotAfterAt = -1;
  for (let i = start; i < end; i++) {
    const c = value.charCodeAt(i);
    if (c === 64 /* @ */) {
      if (at !== -1 || i === start) return false;
      at = i;
    } else if (c === 46 /* . */ && at !== -1 && i > at + 1 && i < end - 1) {
      dotAfterAt = i;
    }
  }
  return at !== -1 && dotAfterAt !== -1;
}

function hasEmailValue(value: string): boolean {
  // Linear scan over whitespace-delimited tokens; avoids regex backtracking.
  let tokenStart = 0;
  for (let i = 0; i <= value.length; i++) {
    const c = i < value.length ? value.charCodeAt(i) : 32;
    const isWhitespace = c === 32 || c === 9 || c === 10 || c === 13;
    if (!isWhitespace) continue;
    if (i > tokenStart && looksLikeEmailToken(value, tokenStart, i)) return true;
    tokenStart = i + 1;
  }
  return false;
}

function hasIpv6Value(value: string): boolean {
  // Linear scan: detect a run of hex/colon/dot chars containing >= 2 colons.
  let colons = 0;
  let runLength = 0;
  for (let i = 0; i <= value.length; i++) {
    const code = i < value.length ? value.charCodeAt(i) : -1;
    const isHex =
      (code >= 48 && code <= 57) ||
      (code >= 65 && code <= 70) ||
      (code >= 97 && code <= 102);
    const isIpChar = isHex || code === 58 /* : */ || code === 46 /* . */;
    if (isIpChar) {
      if (code === 58) colons++;
      runLength++;
      continue;
    }
    if (colons >= 2 && runLength >= 3) return true;
    colons = 0;
    runLength = 0;
  }
  return false;
}

function redactString(value: string): string {
  return hasEmailValue(value) || hasIpv4Value(value) || hasIpv6Value(value)
    ? REDACTED
    : value;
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
