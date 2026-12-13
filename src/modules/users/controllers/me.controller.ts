import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { openApiResponseExamples } from '../../../common/openapi/examples.js';
import {
  SecurityEventType,
  clientDetails,
  emitSecurityEvent,
} from '../../auth/events/security-events.js';
import type { User } from '../users.types.js';
import { UpdateEmailDto } from '../dto/update-email.dto.js';
import { UserDto } from '../dto/user.dto.js';
import { UsersRepository } from '../users.repository.js';

/** The signed-in account, for a client that just signed in. */
@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersRepository,
    private readonly events: EventEmitter2,
  ) {}

  @Get()
  @Can.Anyone()
  @ApiOkResponse({
    type: UserDto.Output,
    description: 'The account the request authenticated as.',
    example: openApiResponseExamples.user,
  })
  @ApiUnauthorizedResponse({
    description: 'The request carried no valid session cookie or access token.',
  })
  find(@CurrentUser() user: User): User {
    return user;
  }

  /** Changes the account email. Requires a verified second factor (MFA). */
  @Patch('email')
  @Authenticate({ mfa: true })
  @Can.Anyone()
  @ApiOkResponse({
    type: UserDto.Output,
    description: 'The account with its new (unverified) email address.',
    example: openApiResponseExamples.user,
  })
  @ApiBadRequestResponse({
    description: 'The body has no valid email address.',
  })
  @ApiUnauthorizedResponse({
    description:
      'The request is not authenticated or has not completed MFA verification.',
  })
  async updateEmail(
    @CurrentUser() user: User,
    @Body() body: UpdateEmailDto,
    @Req() request: Request,
  ): Promise<User> {
    await this.users.updateEmail(user.id, body.email);
    const updated = (await this.users.findById(user.id)) ?? user;

    emitSecurityEvent(this.events, {
      type: SecurityEventType.emailChanged,
      userId: user.id,
      ...clientDetails(request),
      metadata: { email: body.email },
    });

    return updated;
  }
}
