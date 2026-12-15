import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  Authenticate,
  CurrentUser,
  MfaService,
  PasskeyService,
  SignInService,
} from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import { ApiNoContentResponse, ApiOkResponse } from '@nestjs/swagger';
import { Throttle, minutes } from '@nestjs/throttler';
import {
  ApiBadRequestError,
  ApiConflictError,
  ApiTooManyRequestsError,
  ApiUnauthorizedError,
} from '../../../common/openapi/api-error-responses.js';
import {
  openApiHeaders,
  openApiResponseExamples,
} from '../../../common/openapi/examples.js';
import {
  SecurityEventType,
  clientDetails,
  emitSecurityEvent,
} from '../../auth/events/security-events.js';
import { ApiKeysRepository } from '../../auth/services/api-keys.repository.js';
import { CredentialsService } from '../../auth/services/credentials.service.js';
import type { User } from '../users.types.js';
import { DeleteAccountDto } from '../../auth/dto/delete-account.dto.js';
import { UpdateEmailDto } from '../dto/update-email.dto.js';
import { UserDto } from '../dto/user.dto.js';
import { UsersRepository } from '../users.repository.js';

/** The signed-in account, for a client that just signed in. */
@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersRepository,
    private readonly credentials: CredentialsService,
    private readonly signIn: SignInService,
    private readonly mfa: MfaService,
    private readonly passkeys: PasskeyService,
    private readonly apiKeys: ApiKeysRepository,
    private readonly events: EventEmitter2,
  ) {}

  @Get()
  @Can.Anyone()
  @ApiOkResponse({
    type: UserDto.Output,
    description: 'The account the request authenticated as.',
    example: openApiResponseExamples.user,
  })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie or access token.',
  })
  find(@CurrentUser() user: User): User {
    return user;
  }

  /**
   * Changes the account email. Requires a verified second factor and the
   * current password, and marks the new address unverified.
   */
  @Patch('email')
  @Authenticate({ mfa: true })
  @Can.Anyone()
  @ApiOkResponse({
    type: UserDto.Output,
    description: 'The account with its new (unverified) email address.',
    example: openApiResponseExamples.user,
  })
  @ApiBadRequestError({
    description: 'The body has no valid email address or no current password.',
  })
  @ApiUnauthorizedError({
    description:
      'The request is not authenticated, has not completed MFA verification, or the current password is wrong.',
  })
  @ApiConflictError({
    description: 'The email address cannot be used by this account.',
  })
  async updateEmail(
    @CurrentUser() user: User,
    @Body() body: UpdateEmailDto,
    @Req() request: Request,
  ): Promise<User> {
    if (
      !(await this.credentials.verifyCurrentPassword(
        user.id,
        body.currentPassword,
      ))
    ) {
      throw new UnauthorizedException('Invalid current password');
    }

    if (!(await this.users.updateEmail(user.id, body.email))) {
      throw new ConflictException('Email address unavailable');
    }

    const updated = (await this.users.findById(user.id)) ?? user;

    emitSecurityEvent(this.events, {
      type: SecurityEventType.emailChanged,
      userId: user.id,
      ...clientDetails(request),
      metadata: { email: body.email, previousEmail: user.email },
    });

    return updated;
  }

  /**
   * Deletes the signed-in account. The password and a typed confirmation are
   * both required, and MFA must be verified when the account has it.
   *
   * The order is fail-closed: every session, refresh token and API key stops
   * working before the row is touched, and the second factor and passkeys are
   * removed with them, so a failure halfway still leaves no usable
   * credential. The row stays as a soft-deleted tombstone with the personal
   * data stripped, so the audit trail keeps an id to point at.
   */
  @Delete()
  @Authenticate({ mfa: true })
  @Can.Anyone()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 10, ttl: minutes(15) } })
  @ApiNoContentResponse({
    description:
      'The account, its sessions, its refresh tokens and its API keys are gone.',
    headers: { 'Set-Cookie': openApiHeaders.clearedSessionCookie },
  })
  @ApiBadRequestError({
    description:
      'The body has no password, no confirmation, or a confirmation other than `DELETE`.',
  })
  @ApiUnauthorizedError({
    description:
      'The request is not authenticated, has not completed MFA verification, or the password is wrong.',
  })
  @ApiTooManyRequestsError({
    description: 'Too many account deletion attempts from this client.',
    headers: { 'Retry-After': openApiHeaders.retryAfter },
  })
  async deleteAccount(
    @CurrentUser() user: User,
    @Body() body: DeleteAccountDto,
    @Req() request: Request,
  ): Promise<void> {
    if (
      !(await this.credentials.verifyCurrentPassword(user.id, body.password))
    ) {
      throw new UnauthorizedException('Invalid current password');
    }

    await this.signIn.signOutEverywhere(user.id);
    await this.mfa.disable(user.id);

    for (const passkey of await this.passkeys.listPasskeys(user.id)) {
      await this.passkeys.removePasskey(user.id, passkey.id);
    }

    const apiKeysRevoked = await this.apiKeys.revokeAllForUser(user.id);
    await this.users.deleteAccount(user.id);

    emitSecurityEvent(this.events, {
      type: SecurityEventType.accountDeleted,
      userId: user.id,
      ...clientDetails(request),
      metadata: { apiKeysRevoked },
    });
  }
}
