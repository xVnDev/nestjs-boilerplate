import { z } from 'zod';

/**
 * The address an account signs up or signs in with. It is trimmed here and
 * normalized again by the users repository, the single place every read and
 * write compares.
 */
export const emailSchema = z.string().trim().pipe(z.email().max(320));

/**
 * The password as typed: long enough to matter, short enough that the hash
 * stays cheap. Strength rules belong to the product, not the transport.
 */
export const passwordSchema = z.string().min(8).max(128);
