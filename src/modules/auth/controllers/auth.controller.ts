import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CurrentSession,
  CurrentUser,
  EmailVerificationService,
  Public,
  SessionService,
  SignInService,
  TokenService,
  type SessionRecord,
  type TokenPair,
} from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { I18nContext } from '@nestjs/i18n';
import {
  ApiAcceptedResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiParam,
} from '@nestjs/swagger';
import {
  ApiBadRequestError,
  ApiConflictError,
  ApiNotFoundError,
  ApiServiceUnavailableError,
  ApiTooManyRequestsError,
  ApiUnauthorizedError,
} from '../../../common/openapi/api-error-responses.js';
import { SkipThrottle, Throttle, hours, minutes } from '@nestjs/throttler';
import { ErrorCode } from '../../../common/constants/error-codes.js';
import {
  openApiExamples,
  openApiHeaders,
  openApiResponseExamples,
} from '../../../common/openapi/examples.js';
import type { Request, Response } from 'express';
import type { User } from '../../users/users.types.js';
import {
  EmailVerificationSentDto,
  SessionsResponseDto,
  TokenPairDto,
  UserResponseDto,
} from '../dto/auth-response.dto.js';
import { ChangePasswordDto } from '../dto/change-password.dto.js';
import { EmailVerificationDto } from '../dto/email-verification.dto.js';
import { PasswordForgotDto } from '../dto/password-forgot.dto.js';
import { PasswordResetDto } from '../dto/password-reset.dto.js';
import { RefreshTokenDto } from '../dto/refresh-token.dto.js';
import { RevokeTokenDto } from '../dto/revoke-token.dto.js';
import { SecurityEventsResponseDto } from '../dto/security-event.dto.js';
import { SignInDto } from '../dto/sign-in.dto.js';
import { SignUpDto } from '../dto/sign-up.dto.js';
import type { SecurityEventEntity } from '../entities/security-event.entity.js';
import {
  SecurityEventType,
  clientDetails,
  emitSecurityEvent,
} from '../events/security-events.js';
import { AccountMailService } from '../services/account-mail.service.js';
import { CredentialsService } from '../services/credentials.service.js';
import { LoginAttemptsService } from '../services/login-attempts.service.js';
import { SecurityEventsService } from '../services/security-events.service.js';
import { SecurityNotificationsService } from '../services/security-notifications.service.js';

/** What every route that answers with an account returns. */
interface UserResponse {
  user: User;
  mfaRequired?: boolean;
}

/** One row of the "your sessions" list. */
interface SessionResponse {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  lastActiveAt: Date;
  mfa?: SessionRecord['mfa'];
  metadata?: Record<string, unknown>;
  current: boolean;
}

/** One answer for a wrong address and a wrong password: neither reveals which. */
const invalidCredentials = (): UnauthorizedException =>
  new UnauthorizedException({ errorCode: ErrorCode.invalidCredentials });

/** Seconds a client should wait, for the `Retry-After` header. */
const retryAfterSeconds = (milliseconds: number): string =>
  String(Math.max(1, Math.ceil(milliseconds / 1_000)));

/**
 * The browser session a request came with, when it came with one. A bearer
 * client has JWT claims in the same place, and none of its own sessions.
 */
const sessionOf = (session: unknown): SessionRecord | undefined =>
  session !== null && typeof session === 'object' && 'expiresAt' in session
    ? (session as SessionRecord)
    : undefined;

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
    private readonly sessions: SessionService,
    private readonly verification: EmailVerificationService,
    private readonly accountMail: AccountMailService,
    private readonly loginAttempts: LoginAttemptsService,
    private readonly notifications: SecurityNotificationsService,
    private readonly securityEvents: SecurityEventsService,
    private readonly events: EventEmitter2,
    private readonly i18n: I18nContext,
  ) {}

  /** Creates an account, signs the browser in, and mails a verification link. */
  @Public()
  @Throttle({ default: { limit: 10, ttl: hours(1) } })
  @SkipThrottle({ account: true })
  @ApiCreatedResponse({
    type: UserResponseDto.Output,
    description:
      'The new account. The response also sets the `HttpOnly` session cookie.',
    example: openApiResponseExamples.userResponse,
    headers: { 'Set-Cookie': openApiHeaders.sessionCookie },
  })
  @ApiBadRequestError({
    description:
      'The body has no valid email address, or the password does not meet the policy: too short, too long, padded with whitespace, or found in a public breach.',
  })
  @ApiConflictError({
    description: 'An account with this email address already exists.',
  })
  @ApiTooManyRequestsError({
    description: 'Too many sign-up attempts from this client.',
    headers: { 'Retry-After': openApiHeaders.retryAfter },
  })
  @Post('sign-up')
  async signUp(
    @Body() body: SignUpDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponse> {
    await this.assertAllowed(body.email, request, response);

    const user = await this.credentials.register({
      email: body.email,
      password: body.password,
      locale: this.i18n.locale,
    });
    const issued = await this.signInService.signIn(user.id, {
      method: 'password',
    });
    await this.accountMail.sendVerification(user);

    return {
      user,
      mfaRequired: issued.session.mfa === 'pending' ? true : undefined,
    };
  }

  /** Signs the browser in, replacing any previous session. */
  @Public()
  @Throttle({
    default: { limit: 30, ttl: minutes(15) },
    account: { limit: 5, ttl: minutes(15) },
  })
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: UserResponseDto.Output,
    description:
      'The signed-in account. The response also sets the `HttpOnly` session cookie.',
    example: openApiResponseExamples.userResponse,
    headers: { 'Set-Cookie': openApiHeaders.sessionCookie },
  })
  @ApiBadRequestError({
    description: 'The body has no valid email address or password.',
  })
  @ApiUnauthorizedError({
    description: 'The email address and password do not match an account.',
  })
  @ApiTooManyRequestsError({
    description: 'Too many sign-in attempts from this client.',
    headers: { 'Retry-After': openApiHeaders.retryAfter },
  })
  async signIn(
    @Body() body: SignInDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponse> {
    const user = await this.verifiedUser(body, request, response, 'sign-in');

    const issued = await this.signInService.signIn(user.id, {
      method: 'password',
    });

    // The credentials were right, so warn the account about this client before
    // asking for a second factor. The service never fails the sign-in.
    await this.notifications.notifyNewSignIn(user, clientDetails(request));

    return {
      user,
      mfaRequired: issued.session.mfa === 'pending' ? true : undefined,
    };
  }

  /** Ends this browser's session. Without one, it still answers 204. */
  @Public()
  @Post('sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({
    description:
      'The session is gone and its cookie is cleared. Without a session, it still answers 204.',
    headers: { 'Set-Cookie': openApiHeaders.clearedSessionCookie },
  })
  async signOut(
    @Req() request: Request,
    @CurrentSession() session: unknown,
  ): Promise<void> {
    const userId = sessionOf(session)?.userId;

    await this.signInService.signOut();

    emitSecurityEvent(this.events, {
      type: SecurityEventType.signOut,
      userId,
      ...clientDetails(request),
    });
  }

  /** Ends every session and refresh-token family of the signed-in user. */
  @Can.Anyone()
  @Post('sign-out-everywhere')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({
    description:
      'Every session and refresh-token family of the account is gone.',
    headers: { 'Set-Cookie': openApiHeaders.clearedSessionCookie },
  })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie or access token.',
  })
  async signOutEverywhere(
    @CurrentUser() user: User,
    @Req() request: Request,
  ): Promise<void> {
    await this.signInService.signOutEverywhere(user.id);

    emitSecurityEvent(this.events, {
      type: SecurityEventType.signOutEverywhere,
      userId: user.id,
      ...clientDetails(request),
    });
  }

  /** Lists the signed-in user's sessions, marking the one this request used. */
  @Can.Anyone()
  @Get('sessions')
  @ApiOkResponse({
    type: SessionsResponseDto.Output,
    description:
      'The account sessions, oldest first. The one this request used is marked `current`.',
    example: openApiResponseExamples.sessionsResponse,
  })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie or access token.',
  })
  async listSessions(
    @CurrentUser() user: User,
    @CurrentSession() session: unknown,
  ): Promise<{ sessions: SessionResponse[] }> {
    const currentId = sessionOf(session)?.id;
    const sessions = await this.sessions.list(user.id);

    return {
      sessions: sessions.map((record) => ({
        id: record.id,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        lastActiveAt: record.lastActiveAt,
        mfa: record.mfa,
        metadata: record.metadata,
        current: record.id === currentId,
      })),
    };
  }

  /**
   * The newest security events of the signed-in account, newest first: the
   * "your activity" page. The audit trail itself has no write route; the
   * flows record what they did.
   */
  @Can.Anyone()
  @Get('security-events')
  @ApiOkResponse({
    type: SecurityEventsResponseDto.Output,
    description:
      'The newest security events of the signed-in account, newest first.',
    example: openApiResponseExamples.securityEventsResponse,
  })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie or access token.',
  })
  async listSecurityEvents(
    @CurrentUser() user: User,
  ): Promise<{ events: SecurityEventEntity[] }> {
    return { events: await this.securityEvents.listForUser(user.id) };
  }

  /**
   * Ends one of the signed-in user's sessions. An id that belongs to someone
   * else, or to no live session, answers 404.
   */
  @Can.Anyone()
  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiParam({
    name: 'id',
    description: 'The unique identifier of the session to end.',
    example: openApiExamples.sessionId,
    format: 'uuid',
  })
  @ApiNoContentResponse({ description: 'The session is gone.' })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie or access token.',
  })
  @ApiNotFoundError({
    description: 'No live session with this id belongs to the account.',
  })
  async revokeSession(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ): Promise<void> {
    if (!(await this.sessions.revoke(id, { userId: user.id }))) {
      throw new NotFoundException();
    }
  }

  /** Signs a token client in: an access token and a refresh token. */
  @Public()
  @Throttle({
    default: { limit: 30, ttl: minutes(15) },
    account: { limit: 5, ttl: minutes(15) },
  })
  @Post('token')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: TokenPairDto.Output,
    description: 'An access token and the refresh token that replaces it.',
    example: openApiResponseExamples.tokenPair,
  })
  @ApiBadRequestError({
    description: 'The body has no valid email address or password.',
  })
  @ApiUnauthorizedError({
    description: 'The email address and password do not match an account.',
  })
  @ApiTooManyRequestsError({
    description: 'Too many token requests from this client.',
    headers: { 'Retry-After': openApiHeaders.retryAfter },
  })
  async issueTokens(
    @Body() body: SignInDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TokenPair | { mfaRequired: true; methods: string[] }> {
    const user = await this.verifiedUser(body, request, response, 'token');

    try {
      const issued = await this.tokens.issue(user.id, {
        method: 'password',
        claims: { amr: ['pwd'] },
        secondFactor:
          body.code || body.recoveryCode
            ? { code: body.code, recoveryCode: body.recoveryCode }
            : undefined,
      });

      await this.notifications.notifyNewSignIn(user, clientDetails(request));

      return issued;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'mfa_required'
      ) {
        return { mfaRequired: true, methods: ['totp', 'recovery-code'] };
      }
      throw error;
    }
  }

  /**
   * Spends a refresh token: a new access token, and a new refresh token.
   *
   * The body carries no address, so the account window's `skipIf` counts
   * these attempts by IP only.
   */
  @Public()
  @Throttle({
    default: { limit: 10, ttl: minutes(15) },
    account: { limit: 3, ttl: minutes(15) },
  })
  @Post('token/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: TokenPairDto.Output,
    description:
      'A new access token and a new refresh token. The spent refresh token no longer works.',
    example: openApiResponseExamples.tokenPair,
  })
  @ApiBadRequestError({
    description: 'The body does not carry a refresh token.',
  })
  @ApiUnauthorizedError({
    description: 'The refresh token is unknown, expired, or already spent.',
  })
  @ApiTooManyRequestsError({
    description: 'Too many refresh attempts from this client.',
    headers: { 'Retry-After': openApiHeaders.retryAfter },
  })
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
  @ApiNoContentResponse({
    description:
      'The refresh token is gone. An unknown token answers 204 too, so the route does not reveal which tokens exist.',
  })
  @ApiBadRequestError({
    description: 'The body does not carry a refresh token.',
  })
  async revokeTokens(@Body() body: RevokeTokenDto): Promise<void> {
    await this.tokens.revoke(body.refreshToken);
  }

  /** Burns a verification link and marks the address it names. */
  @Public()
  @Post('email/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({
    description: 'The link was valid and the email address is now verified.',
  })
  @ApiBadRequestError({
    description: 'The verification token is unknown, used, or expired.',
  })
  async verifyEmail(@Body() body: EmailVerificationDto): Promise<void> {
    const verified = await this.verification.verify(body.token);

    if (!verified) {
      throw new BadRequestException();
    }
  }

  /** Mails a new verification link, at most one a minute per account. */
  @Can.Anyone()
  @Post('email/verification')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiAcceptedResponse({
    type: EmailVerificationSentDto.Output,
    description:
      'Whether the verification mail went out. A second request within a minute answers `sent: false`.',
    example: openApiResponseExamples.emailVerificationSent,
  })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie or access token.',
  })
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
  @Throttle({
    default: { limit: 10, ttl: minutes(15) },
    account: { limit: 3, ttl: minutes(15) },
  })
  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiAcceptedResponse({
    description:
      'The request is accepted whether or not the address has an account, so the route cannot be used to find out which ones do.',
  })
  @ApiBadRequestError({
    description: 'The body has no valid email address.',
  })
  @ApiTooManyRequestsError({
    description: 'Too many reset requests from this client.',
    headers: { 'Retry-After': openApiHeaders.retryAfter },
  })
  async forgotPassword(
    @Body() body: PasswordForgotDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.assertAllowed(body.email, request, response);

    this.accountMail.requestPasswordReset(body.email);
  }

  /**
   * Replaces the password of the signed-in account, then ends its other
   * sessions. The session this request used stays live, so the browser that
   * changed the password does not have to sign in again.
   */
  @Can.Anyone()
  @Post('password/change')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 10, ttl: minutes(15) } })
  @ApiNoContentResponse({
    description:
      'The password changed and every other session of the account ended.',
  })
  @ApiBadRequestError({
    description:
      'The body is incomplete, or the new password does not meet the policy: too short, too long, padded with whitespace, or found in a public breach. The password is unchanged.',
  })
  @ApiUnauthorizedError({
    description:
      'The request carried no valid session cookie or access token, or the current password is wrong.',
  })
  @ApiServiceUnavailableError({
    description:
      'A fail-closed breach check could not run, so the password is unchanged.',
  })
  @ApiTooManyRequestsError({
    description: 'Too many password changes from this client.',
    headers: { 'Retry-After': openApiHeaders.retryAfter },
  })
  async changePassword(
    @Body() body: ChangePasswordDto,
    @CurrentUser() user: User,
    @CurrentSession() session: unknown,
    @Req() request: Request,
  ): Promise<void> {
    await this.credentials.changePassword(
      user.id,
      body.currentPassword,
      body.newPassword,
    );

    const currentId = sessionOf(session)?.id;

    await this.sessions.revokeAll(
      user.id,
      currentId === undefined ? undefined : { except: currentId },
    );

    emitSecurityEvent(this.events, {
      type: SecurityEventType.passwordChanged,
      userId: user.id,
      ...clientDetails(request),
    });
  }

  /** Sets a new password from a reset link, and ends the account's sessions. */
  @Public()
  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({
    description:
      'The password changed and the account sessions ended. Sign in again with the new password.',
  })
  @ApiBadRequestError({
    description:
      'The reset token is unknown, used, or expired, or the password does not meet the policy: too short, too long, padded with whitespace, or found in a public breach. A refused password leaves the link usable.',
  })
  @ApiServiceUnavailableError({
    description:
      'A fail-closed breach check could not run, so the password was not changed and the link is still usable.',
  })
  async resetPassword(
    @Body() body: PasswordResetDto,
    @Req() request: Request,
  ): Promise<void> {
    const result = await this.accountMail.resetPassword(
      body.token,
      body.password,
    );

    if (!result) {
      throw new BadRequestException();
    }

    emitSecurityEvent(this.events, {
      type: SecurityEventType.passwordReset,
      userId: result.userId,
      ...clientDetails(request),
    });
  }

  /** The client address a failure is counted against. */
  private clientIp(request: Request): string {
    return typeof request.ip === 'string' ? request.ip : '';
  }

  /**
   * Refuses the request while the account-and-address key or the client
   * address is locked out.
   *
   * Checked before the credentials are looked at, so a correct password does
   * not get in during a lockout and an attacker learns nothing from trying it.
   * The address check catches credential stuffing: many accounts failing from
   * one client inside the longer window.
   */
  private async assertAllowed(
    email: string,
    request: Request,
    response: Response,
    context?: 'sign-in' | 'token',
  ): Promise<void> {
    const ip = this.clientIp(request);
    const [account, stuffing] = await Promise.all([
      this.loginAttempts.status(email, ip),
      this.loginAttempts.stuffingStatus(ip),
    ]);

    if (!account.blocked && !stuffing.blocked) {
      return;
    }

    if (context) {
      emitSecurityEvent(this.events, {
        type: SecurityEventType.signInFailed,
        ...clientDetails(request),
        metadata: { email, reason: 'locked_out', context },
      });
    }

    throw this.lockedOut(
      account.blocked ? account.retryAfterMs : stuffing.retryAfterMs,
      response,
    );
  }

  /**
   * Verifies the credentials of a sign-in, counting the failure.
   *
   * A failure is counted against the email and the client address, and the
   * answer becomes `429` once that key is locked out; below the limit the
   * client still gets `401`, with the growing `Retry-After` delay. A success
   * forgets the failures of the key.
   */
  private async verifiedUser(
    body: SignInDto,
    request: Request,
    response: Response,
    context: 'sign-in' | 'token',
  ): Promise<User> {
    const ip = this.clientIp(request);

    await this.assertAllowed(body.email, request, response, context);

    const user = await this.credentials.verify(body.email, body.password);

    if (user) {
      await this.loginAttempts.clear(body.email, ip);

      emitSecurityEvent(this.events, {
        type: SecurityEventType.signInSucceeded,
        userId: user.id,
        ...clientDetails(request),
        metadata: { context },
      });

      return user;
    }

    const state = await this.loginAttempts.recordFailure(body.email, ip);

    emitSecurityEvent(this.events, {
      type: SecurityEventType.signInFailed,
      ...clientDetails(request),
      metadata: {
        email: body.email,
        reason: state.blocked ? 'locked_out' : 'invalid_credentials',
        context,
      },
    });

    if (state.blocked) {
      throw this.lockedOut(state.retryAfterMs, response);
    }

    response.setHeader('Retry-After', retryAfterSeconds(state.retryAfterMs));

    throw invalidCredentials();
  }

  /** `429` for a locked-out key, with the delay the client should wait. */
  private lockedOut(retryAfterMs: number, response: Response): HttpException {
    response.setHeader('Retry-After', retryAfterSeconds(retryAfterMs));

    return new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        errorCode: ErrorCode.tooManyLoginAttempts,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
