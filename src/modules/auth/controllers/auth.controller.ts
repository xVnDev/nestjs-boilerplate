import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CurrentUser,
  EmailVerificationService,
  Public,
  SignInService,
  TokenService,
  type TokenPair,
} from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import { EmailVerificationDto } from '../dto/email-verification.dto.js';
import { PasswordForgotDto } from '../dto/password-forgot.dto.js';
import { PasswordResetDto } from '../dto/password-reset.dto.js';
import { RefreshTokenDto } from '../dto/refresh-token.dto.js';
import { RevokeTokenDto } from '../dto/revoke-token.dto.js';
import { SignInDto } from '../dto/sign-in.dto.js';
import { SignUpDto } from '../dto/sign-up.dto.js';
import { AccountMailService } from '../services/account-mail.service.js';
import { CredentialsService } from '../services/credentials.service.js';

/** What every route that answers with an account returns. */
interface UserResponse {
  user: User;
}

/** One answer for a wrong address and a wrong password: neither reveals which. */
const invalidCredentials = (): UnauthorizedException =>
  new UnauthorizedException('Invalid email or password');

/**
 * Signing in and out, the tokens mobile and API clients sign in with, and the
 * flows that prove an address and choose a new password.
 *
 * Browsers get an `HttpOnly` session cookie, set by `SignInService` on this
 * response. Clients that keep tokens post to `/auth/token` and exchange the
 * refresh token they get for a new pair at `/auth/token/refresh`.
 *
 * Guest routes are `@Public()`: signing in is what a guest does, and a stale
 * cookie must not keep a browser from signing out. The two routes that act on
 * the signed-in account, signing out everywhere and resending a verification
 * mail, are not.
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly signInService: SignInService,
    private readonly tokens: TokenService,
    private readonly verification: EmailVerificationService,
    private readonly accountMail: AccountMailService,
  ) {}

  /** Creates an account, signs the browser in, and mails a verification link. */
  @Public()
  @Post('sign-up')
  async signUp(@Body() body: SignUpDto): Promise<UserResponse> {
    const user = await this.credentials.register(body);
    await this.signInService.signIn(user.id, { method: 'password' });
    await this.accountMail.sendVerification(user);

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

  /** Burns a verification link and marks the address it names. */
  @Public()
  @Post('email/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  async verifyEmail(@Body() body: EmailVerificationDto): Promise<void> {
    const verified = await this.verification.verify(body.token);

    if (!verified) {
      throw new BadRequestException('Invalid or expired verification link');
    }
  }

  /** Mails a new verification link, at most one a minute per account. */
  @Post('email/verification')
  @HttpCode(HttpStatus.ACCEPTED)
  resendEmailVerification(
    @CurrentUser() user: User,
  ): Promise<{ sent: boolean }> {
    return this.accountMail.sendVerification(user);
  }

  /**
   * Starts a password reset. Answers `202` at once for every address, so the
   * route does not reveal which ones have accounts.
   */
  @Public()
  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  forgotPassword(@Body() body: PasswordForgotDto): void {
    this.accountMail.requestPasswordReset(body.email);
  }

  /** Sets a new password from a reset link, and ends the account's sessions. */
  @Public()
  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetPassword(@Body() body: PasswordResetDto): Promise<void> {
    const result = await this.accountMail.resetPassword(
      body.token,
      body.password,
    );

    if (!result) {
      throw new BadRequestException('Invalid or expired reset link');
    }
  }
}
