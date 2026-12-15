import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import {
  ApiBadRequestError,
  ApiUnauthorizedError,
} from '../../../common/openapi/api-error-responses.js';
import { Can } from '@nestjs/authorization';
import {
  Authenticate,
  CurrentUser,
  MfaService,
  Public,
  SessionService,
  SignInService,
  TokenService,
} from '@nestjs/authentication';
import { UsersRepository } from '../../users/users.repository.js';
import type { User } from '../../users/users.types.js';
import { MfaCodeDto } from '../dto/mfa-code.dto.js';
import { MfaVerifyDto } from '../dto/mfa-verify.dto.js';
import {
  SecurityEventType,
  clientDetails,
  emitSecurityEvent,
} from '../events/security-events.js';

/** MFA enrollment, confirmation and second-factor verification. */
@Controller('auth/mfa')
export class MfaController {
  constructor(
    private readonly mfa: MfaService,
    private readonly signInService: SignInService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly events: EventEmitter2,
    private readonly users: UsersRepository,
  ) {}

  /** Starts TOTP enrollment and returns the secret/otpauth URI. */
  @Can.Anyone()
  @Post('enroll')
  @ApiCreatedResponse({ description: 'TOTP enrollment started.' })
  @ApiUnauthorizedError({ description: 'The request is not authenticated.' })
  async enroll(@CurrentUser() user: User, @Req() request: Request) {
    const enrollment = await this.mfa.enroll(user.id, user.email);

    emitSecurityEvent(this.events, {
      type: SecurityEventType.mfaEnrollmentStarted,
      userId: user.id,
      ...clientDetails(request),
      metadata: { replace: false },
    });

    return enrollment;
  }

  /** Replaces an existing authenticator (requires verified MFA session). */
  @Authenticate({ mfa: true })
  @Can.Anyone()
  @Post('replace')
  @ApiCreatedResponse({ description: 'TOTP replacement enrollment started.' })
  @ApiUnauthorizedError({ description: 'MFA verification is required.' })
  async replace(@CurrentUser() user: User, @Req() request: Request) {
    const enrollment = await this.mfa.enroll(user.id, user.email, {
      replace: true,
    });

    emitSecurityEvent(this.events, {
      type: SecurityEventType.mfaEnrollmentStarted,
      userId: user.id,
      ...clientDetails(request),
      metadata: { replace: true },
    });

    return enrollment;
  }

  /** Confirms the pending authenticator with its first code. */
  @Can.Anyone()
  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    description: 'Authenticator confirmed and recovery codes returned.',
  })
  @ApiBadRequestError({ description: 'The code is invalid.' })
  async confirm(
    @CurrentUser() user: User,
    @Body() body: MfaCodeDto,
    @Req() request: Request,
  ) {
    // Confirms the authenticator and rotates the current browser session when present.
    const confirmed = await this.signInService.confirmMfa(user.id, body.code);
    if (!confirmed) {
      emitSecurityEvent(this.events, {
        type: SecurityEventType.mfaEnrollmentFailed,
        userId: user.id,
        ...clientDetails(request),
        metadata: { reason: 'invalid_code' },
      });

      throw new BadRequestException('Invalid or expired code');
    }

    // Enabling MFA invalidates other sessions/tokens. Keep the newest verified browser session.
    const sessions = await this.sessions.list(user.id);
    const current = sessions
      .filter((item) => item.mfa === 'verified')
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    await this.sessions.revokeAll(
      user.id,
      current ? { except: current.id } : undefined,
    );
    await this.tokens.revokeAll(user.id);

    const recoveryCodes = await this.mfa.generateRecoveryCodes(user.id);

    emitSecurityEvent(this.events, {
      type: SecurityEventType.mfaEnrolled,
      userId: user.id,
      ...clientDetails(request),
    });

    return { recoveryCodes };
  }

  /** Disables MFA for the signed-in user (requires verified MFA). */
  @Authenticate({ mfa: true })
  @Can.Anyone()
  @Post('disable')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'MFA disabled.' })
  @ApiUnauthorizedError({ description: 'MFA verification is required.' })
  async disable(@CurrentUser() user: User, @Req() request: Request) {
    await this.mfa.disable(user.id);
    const current = await this.signInService.rotateSession();
    await this.sessions.revokeAll(
      user.id,
      current ? { except: current.session.id } : undefined,
    );
    await this.tokens.revokeAll(user.id);

    emitSecurityEvent(this.events, {
      type: SecurityEventType.mfaDisabled,
      userId: user.id,
      ...clientDetails(request),
    });

    return { disabled: true };
  }

  /**
   * Verifies the second factor for a pending session. A pending session is
   * anonymous to the guard, so this route is public and reads the cookie
   * through `completeMfa()` itself.
   */
  @Public()
  @Can.Anyone()
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    description: 'Second factor verified; session is now fully signed in.',
  })
  @ApiUnauthorizedError({
    description: 'The code is invalid or no pending session exists.',
  })
  async verify(
    @CurrentUser() current: User | null,
    @Body() body: MfaVerifyDto,
    @Req() request: Request,
  ) {
    const issued = await this.signInService.completeMfa({
      code: body.code,
      recoveryCode: body.recoveryCode,
    });
    if (!issued) {
      emitSecurityEvent(this.events, {
        type: SecurityEventType.mfaVerificationFailed,
        userId: current?.id,
        ...clientDetails(request),
        metadata: { reason: 'invalid_code' },
      });

      throw new UnauthorizedException('Invalid or expired code');
    }

    // The pending session is not authenticated by the guard, so load the user
    // from the session the second factor just completed.
    const user = current ?? (await this.users.findById(issued.session.userId));
    if (!user) {
      throw new UnauthorizedException();
    }

    emitSecurityEvent(this.events, {
      type: SecurityEventType.mfaVerified,
      userId: user.id,
      ...clientDetails(request),
      metadata: {
        method: body.recoveryCode ? 'recovery_code' : 'totp',
      },
    });

    return { user };
  }
}
