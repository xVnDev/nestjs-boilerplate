import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  AuthenticationRegistry,
  type OAuthTokens,
  OidcAccountResolver,
  type OidcProfile,
  type OidcResolveContext,
} from '@nestjs/authentication';
import { UsersRepository } from '../../users/users.repository.js';

/**
 * Maps a Google (or any OIDC provider) account to a local one: a returning
 * identity signs in as the user it is linked to, a new one is linked to an
 * account whose address both sides verified, and anything less certain is
 * refused rather than guessed.
 */
@Injectable()
export class AccountLinker extends OidcAccountResolver {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('oidc', this);
  }

  async resolveUser(
    profile: OidcProfile,
    _tokens: OAuthTokens,
    { linkTo }: OidcResolveContext,
  ): Promise<{ id: string } | null> {
    const linked = await this.users.findByIdentity(
      profile.provider,
      profile.subject,
    );

    // "Connect Google" from the account page: link to the signed-in customer.
    if (linkTo) {
      if (linked && linked.id !== linkTo.id) {
        throw new ConflictException(
          'This account is linked to another customer',
        );
      }

      return (
        (await this.users.linkIdentity(
          linkTo.id,
          profile.provider,
          profile.subject,
        )) ?? null
      );
    }

    // A returning account: sign in the user it is linked to.
    if (linked) {
      return linked;
    }

    // First visit. Trust only an address the provider verified, or anyone
    // could claim any account.
    if (!profile.email || !profile.emailVerified) {
      return null; // 403
    }

    const existing = await this.users.findByEmail(profile.email);

    if (!existing) {
      const user = await this.users.create({
        email: profile.email,
        passwordHash: null,
        emailVerified: true,
      });

      return (
        (await this.users.linkIdentity(
          user.id,
          profile.provider,
          profile.subject,
        )) ?? null
      );
    }

    // Link by email only if the account's owner proved the address to us too.
    // Otherwise whoever signed up with it, with a password of their choosing,
    // would share the account with the customer.
    if (!existing.emailVerified) {
      throw new ForbiddenException(
        'Sign in with your password, then connect this provider from your account',
      );
    }

    return (
      (await this.users.linkIdentity(
        existing.id,
        profile.provider,
        profile.subject,
      )) ?? null
    );
  }
}
