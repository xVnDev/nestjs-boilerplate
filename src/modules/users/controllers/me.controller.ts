import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiOkResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { openApiResponseExamples } from '../../../common/openapi/examples.js';
import type { User } from '../users.types.js';
import { UserDto } from '../dto/user.dto.js';

/** The signed-in account, for a client that just signed in. */
@Controller('me')
export class MeController {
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
}
