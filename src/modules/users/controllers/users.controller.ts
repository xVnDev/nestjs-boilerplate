import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  openApiExamples,
  openApiResponseExamples,
} from '../../../common/openapi/examples.js';
import type { User } from '../users.types.js';
import { UpdateRolesDto } from '../dto/update-roles.dto.js';
import { UserDto, UsersResponseDto } from '../dto/user.dto.js';
import { routeParam } from '../../../common/utils/route-param.util.js';
import { UserPolicy } from '../users.policy.js';
import { UsersRepository } from '../users.repository.js';

const userIdParam = {
  name: 'id',
  description: 'The unique identifier of the account.',
  example: openApiExamples.userId,
  format: 'uuid',
};

/**
 * Accounts for the staff pages. The policy decides who sees the listing, who
 * sees one account, and who changes roles; the routes only read and write.
 */
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersRepository) {}

  @Get()
  @Can(UserPolicy, 'viewAll')
  @ApiOkResponse({
    type: UsersResponseDto.Output,
    description: 'Every account, oldest first.',
    example: openApiResponseExamples.usersResponse,
  })
  @ApiUnauthorizedResponse({
    description: 'The request carried no valid session cookie or access token.',
  })
  @ApiForbiddenResponse({
    description: 'The signed-in account may not list accounts.',
  })
  async findAll(): Promise<{ users: User[] }> {
    return { users: await this.users.list() };
  }

  @Get(':id')
  @Can(UserPolicy, 'view', routeParam('id'))
  @ApiParam(userIdParam)
  @ApiOkResponse({
    type: UserDto.Output,
    description: 'The account with this id.',
    example: openApiResponseExamples.user,
  })
  @ApiUnauthorizedResponse({
    description: 'The request carried no valid session cookie or access token.',
  })
  @ApiForbiddenResponse({
    description: 'The signed-in account may not view this account.',
  })
  @ApiNotFoundResponse({ description: 'No account has this id.' })
  findOne(@Param('id') id: string): Promise<User> {
    return this.find(id);
  }

  @Patch(':id/roles')
  @Can(UserPolicy, 'update')
  @ApiParam(userIdParam)
  @ApiOkResponse({
    type: UserDto.Output,
    description: 'The account, with the roles it now holds.',
    example: openApiResponseExamples.user,
  })
  @ApiBadRequestResponse({
    description: 'The body does not name at least one known role.',
  })
  @ApiUnauthorizedResponse({
    description: 'The request carried no valid session cookie or access token.',
  })
  @ApiForbiddenResponse({
    description: 'The signed-in account may not change roles.',
  })
  @ApiNotFoundResponse({ description: 'No account has this id.' })
  async updateRoles(
    @Param('id') id: string,
    @Body() body: UpdateRolesDto,
  ): Promise<User> {
    if (!(await this.users.updateRoles(id, body.roles))) {
      throw new NotFoundException('User not found');
    }

    return this.find(id);
  }

  private async find(id: string): Promise<User> {
    const user = await this.users.findById(id);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }
}
