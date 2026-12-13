import {
  Body,
  ConflictException,
  Controller,
  Get,
  Patch,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import { ApiOkResponse } from '@nestjs/swagger';
import {
  ApiBadRequestError,
  ApiConflictError,
  ApiUnauthorizedError,
} from '../../../common/openapi/api-error-responses.js';
import { openApiResponseExamples } from '../../../common/openapi/examples.js';
import {
  SecurityEventType,
  clientDetails,
  emitSecurityEvent,
} from '../../auth/events/security-events.js';
import { CredentialsService } from '../../auth/services/credentials.service.js';
import type { User } from '../users.types.js';
import { UpdateEmailDto } from '../dto/update-email.dto.js';
import { UserDto } from '../dto/user.dto.js';
import { UsersRepository } from '../users.repository.js';

/** The signed-in account, for a client that just signed in. */
@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersRepository,
    private readonly credentials: CredentialsService,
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
}
