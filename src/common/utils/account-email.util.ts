/**
 * The canonical form of an email address: trimmed, in Unicode NFC, lowercased.
 *
 * The password reset handler is called with an address prepared this way, so
 * the same form is used to group rate-limited requests by account.
 */
export const normalizeEmail = (email: string): string =>
  email.trim().normalize('NFC').toLowerCase();

/**
 * The email address a request signs in with, when its body carries one.
 *
 * Used as the account key of the rate limiter: attempts against one account
 * are counted together, whatever the client's address, so a password guesser
 * cannot spread its tries over many IPs. Requests without an email in the
 * body (`token/refresh`, `sign-out`) have no account key.
 */
export const accountEmail = (request: {
  body?: unknown;
}): string | undefined => {
  const body = request.body;

  if (typeof body !== 'object' || body === null) {
    return undefined;
  }

  const email = (body as { email?: unknown }).email;

  if (typeof email !== 'string') {
    return undefined;
  }

  const normalized = normalizeEmail(email);

  return normalized.length > 0 ? normalized : undefined;
};
