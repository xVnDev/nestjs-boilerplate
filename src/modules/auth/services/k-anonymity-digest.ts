import { createHash } from 'node:crypto';

/** The five hex characters Have I Been Pwned's range API accepts. */
const PREFIX_LENGTH = 5;

/**
 * The upper-case SHA-1 of a password, split for a range lookup.
 *
 * The algorithm is the range API's, not the app's: Have I Been Pwned only
 * answers SHA-1 (or NTLM) digests, so a stronger hash matches no suffix and
 * would report every password as clean. The digest is a one-way lookup key for
 * an anonymous five-character range, never a stored credential: only `prefix`
 * leaves the process, `suffix` stays in memory for the request, nothing writes
 * the digest down, and `PasswordHasher` (scrypt) remains the only thing that
 * hashes a password for storage. The password is encoded as UTF-8, the form
 * the API hashed when it built its list.
 *
 * Static analysis cannot tell this use apart from a password stored with a
 * weak hash. CodeQL's `js/insufficient-password-hash` reports one alert per
 * call into this file, so the file is left out of the CodeQL analysis in
 * `.github/codeql/codeql-config.yml` rather than dismissed alert by alert, and
 * SonarJS's S4790 is suppressed on the call below. Do not replace SHA-1 here:
 * it would silently stop the breach check from matching anything.
 *
 * @see https://haveibeenpwned.com/API/v3#PwnedPasswords
 */
export const kAnonymityDigest = (
  password: string,
): { prefix: string; suffix: string } => {
  // SHA-1 is the range API's algorithm, not a password hash: see above.
  const hash = createHash('sha1') // NOSONAR
    .update(password, 'utf8')
    .digest('hex')
    .toUpperCase();

  return {
    prefix: hash.slice(0, PREFIX_LENGTH),
    suffix: hash.slice(PREFIX_LENGTH),
  };
};
