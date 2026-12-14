import type { UsersCursor } from './users.types.js';

/** The character between the time and the id inside a decoded cursor. */
const SEPARATOR = '|';

/** The longest cursor a client may send back, in characters. */
export const maxUsersCursorLength = 512;

/** The shape of an account id: the UUID every row gets. */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Turns the last account of a page into the token the next request sends
 * back. It carries no secret: a client that decodes it reads the creation
 * time and the id of an account it could list anyway.
 */
export const encodeUsersCursor = ({ createdAt, id }: UsersCursor): string =>
  Buffer.from(`${createdAt.toISOString()}${SEPARATOR}${id}`, 'utf8').toString(
    'base64url',
  );

/**
 * Reads a cursor a client sent back. Anything this module did not write, or a
 * token that does not decode to a time and an id, answers `undefined`, so the
 * route refuses it instead of paging from an arbitrary position. Re-encoding
 * the parsed value also rejects a token that is not in its canonical form.
 */
export const decodeUsersCursor = (cursor: string): UsersCursor | undefined => {
  if (cursor.length === 0 || cursor.length > maxUsersCursorLength) {
    return undefined;
  }

  const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
  const separator = decoded.lastIndexOf(SEPARATOR);
  if (separator <= 0) {
    return undefined;
  }

  const createdAt = new Date(decoded.slice(0, separator));
  const id = decoded.slice(separator + 1);
  if (Number.isNaN(createdAt.getTime()) || !UUID_PATTERN.test(id)) {
    return undefined;
  }

  const parsed: UsersCursor = { createdAt, id };

  return encodeUsersCursor(parsed) === cursor ? parsed : undefined;
};
