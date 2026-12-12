import { Body, Controller, Get, Patch } from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { openApiResponseExamples } from '../../../common/openapi/examples.js';
import type { User } from '../users.types.js';
import { UpdateEmailDto } from '../dto/update-email.dto.js';
import { UserDto } from '../dto/user.dto.js';
import { UsersRepository } from '../users.repository.js';

/** The signed-in account, for a client that just signed in. */
@Controller('me')
export class MeController {
  constructor(private readonly users: UsersRepository) {}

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
  ): Promise<User> {
    await this.users.updateEmail(user.id, body.email);
    return (await this.users.findById(user.id)) ?? user;
  }
}
