import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CurrentUser,
  Public,
  SignInService,
  TokenService,
  type TokenPair,
} from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import { RefreshTokenDto } from '../dto/refresh-token.dto.js';
import { RevokeTokenDto } from '../dto/revoke-token.dto.js';
import { SignInDto } from '../dto/sign-in.dto.js';
import { SignUpDto } from '../dto/sign-up.dto.js';
import { CredentialsService } from '../services/credentials.service.js';

/** What every route that answers with an account returns. */
interface UserResponse {
  user: User;
}

/** One answer for a wrong address and a wrong password: neither reveals which. */
const invalidCredentials = (): UnauthorizedException =>
  new UnauthorizedException('Invalid email or password');

/**
 * Signing in and out, and the tokens mobile and API clients sign in with.
 *
 * Browsers get an `HttpOnly` session cookie, set by `SignInService` on this
 * response. Clients that keep tokens post to `/auth/token` and exchange the
 * refresh token they get for a new pair at `/auth/token/refresh`.
 *
 * Every route here is `@Public()`: signing in is what a guest does, and a
 * stale cookie must not keep a browser from signing out.
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly signInService: SignInService,
    private readonly tokens: TokenService,
  ) {}

  /** Creates an account and signs the browser in. */
  @Public()
  @Post('sign-up')
  async signUp(@Body() body: SignUpDto): Promise<UserResponse> {
    const user = await this.credentials.register(body);
    await this.signInService.signIn(user.id, { method: 'password' });

    return { user };
  }

  /** Signs the browser in, replacing any previous session. */
  @Public()
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(@Body() body: SignInDto): Promise<UserResponse> {
    const user = await this.credentials.verify(body.email, body.password);

    if (!user) {
      throw invalidCredentials();
    }

    await this.signInService.signIn(user.id, { method: 'password' });

    return { user };
  }

  /** Ends this browser's session. Without one, it still answers 204. */
  @Public()
  @Post('sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOut(): Promise<void> {
    await this.signInService.signOut();
  }

  /** Ends every session and refresh-token family of the signed-in user. */
  @Post('sign-out-everywhere')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOutEverywhere(@CurrentUser() user: User): Promise<void> {
    await this.signInService.signOutEverywhere(user.id);
  }

  /** Signs a token client in: an access token and a refresh token. */
  @Public()
  @Post('token')
  @HttpCode(HttpStatus.OK)
  async issueTokens(@Body() body: SignInDto): Promise<TokenPair> {
    const user = await this.credentials.verify(body.email, body.password);

    if (!user) {
      throw invalidCredentials();
    }

    return this.tokens.issue(user.id, {
      method: 'password',
      claims: { amr: ['pwd'] },
    });
  }

  /** Spends a refresh token: a new access token, and a new refresh token. */
  @Public()
  @Post('token/refresh')
  @HttpCode(HttpStatus.OK)
  refreshTokens(@Body() body: RefreshTokenDto): Promise<TokenPair> {
    return this.tokens.refresh(body.refreshToken);
  }

  /**
   * Signs one token client out. An unknown token answers 204 too, so the
   * route does not reveal which tokens exist (RFC 7009).
   */
  @Public()
  @Post('token/revoke')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeTokens(@Body() body: RevokeTokenDto): Promise<void> {
    await this.tokens.revoke(body.refreshToken);
  }
}
