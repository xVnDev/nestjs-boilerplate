import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Can } from '@nestjs/authorization';
import {
  Authenticate,
  CurrentUser,
  MfaService,
  SessionService,
  SignInService,
  TokenService,
} from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import { MfaCodeDto } from '../dto/mfa-code.dto.js';
import { MfaVerifyDto } from '../dto/mfa-verify.dto.js';

/** MFA enrollment, confirmation and second-factor verification. */
@Controller('auth/mfa')
export class MfaController {
  constructor(
    private readonly mfa: MfaService,
    private readonly signInService: SignInService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
  ) {}

  /** Starts TOTP enrollment and returns the secret/otpauth URI. */
  @Can.Anyone()
  @Post('enroll')
  @ApiCreatedResponse({ description: 'TOTP enrollment started.' })
  @ApiUnauthorizedResponse({ description: 'The request is not authenticated.' })
  enroll(@CurrentUser() user: User) {
    return this.mfa.enroll(user.id, user.email);
  }

  /** Replaces an existing authenticator (requires verified MFA session). */
  @Authenticate({ mfa: true })
  @Can.Anyone()
  @Post('replace')
  @ApiCreatedResponse({ description: 'TOTP replacement enrollment started.' })
  @ApiUnauthorizedResponse({ description: 'MFA verification is required.' })
  replace(@CurrentUser() user: User) {
    return this.mfa.enroll(user.id, user.email, { replace: true });
  }

  /** Confirms the pending authenticator with its first code. */
  @Can.Anyone()
  @Post('confirm')
  @ApiOkResponse({
    description: 'Authenticator confirmed and recovery codes returned.',
  })
  @ApiBadRequestResponse({ description: 'The code is invalid.' })
  async confirm(@CurrentUser() user: User, @Body() body: MfaCodeDto) {
    // Confirms the authenticator and rotates the current browser session when present.
    const confirmed = await this.signInService.confirmMfa(user.id, body.code);
    if (!confirmed) {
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
    return { recoveryCodes };
  }

  /** Disables MFA for the signed-in user (requires verified MFA). */
  @Authenticate({ mfa: true })
  @Can.Anyone()
  @Post('disable')
  @ApiOkResponse({ description: 'MFA disabled.' })
  @ApiUnauthorizedResponse({ description: 'MFA verification is required.' })
  async disable(@CurrentUser() user: User) {
    await this.mfa.disable(user.id);
    const current = await this.signInService.rotateSession();
    await this.sessions.revokeAll(
      user.id,
      current ? { except: current.session.id } : undefined,
    );
    await this.tokens.revokeAll(user.id);
    return { disabled: true };
  }

  /** Verifies the second factor for a pending session. */
  @Can.Anyone()
  @Post('verify')
  @ApiOkResponse({
    description: 'Second factor verified; session is now fully signed in.',
  })
  @ApiUnauthorizedResponse({
    description: 'The code is invalid or no pending session exists.',
  })
  async verify(@CurrentUser() user: User, @Body() body: MfaVerifyDto) {
    const issued = await this.signInService.completeMfa({
      code: body.code,
      recoveryCode: body.recoveryCode,
    });
    if (!issued) {
      throw new UnauthorizedException('Invalid or expired code');
    }
    return { user };
  }
}
