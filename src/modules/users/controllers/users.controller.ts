import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Query,
  Req,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ApiOkResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import {
  ApiBadRequestError,
  ApiForbiddenError,
  ApiNotFoundError,
  ApiUnauthorizedError,
} from '../../../common/openapi/api-error-responses.js';
import {
  openApiExamples,
  openApiResponseExamples,
} from '../../../common/openapi/examples.js';
import type { Request } from 'express';
import type { User } from '../users.types.js';
import { ErrorCode } from '../../../common/constants/error-codes.js';
import {
  ListUsersQueryDto,
  defaultUserPageSize,
  maxUserPageSize,
} from '../dto/list-users-query.dto.js';
import { UpdateRolesDto } from '../dto/update-roles.dto.js';
import { UserDto, UsersResponseDto } from '../dto/user.dto.js';
import { routeParam } from '../../../common/utils/route-param.util.js';
import { decodeUsersCursor, encodeUsersCursor } from '../users-cursor.util.js';
import {
  SecurityEventType,
  clientDetails,
  emitSecurityEvent,
} from '../../auth/events/security-events.js';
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
  constructor(
    private readonly users: UsersRepository,
    private readonly events: EventEmitter2,
  ) {}

  @Get()
  @Can(UserPolicy, 'viewAll')
  @ApiQuery({
    name: 'limit',
    required: false,
    description: `How many accounts one page carries, from 1 to ${maxUserPageSize}. Defaults to ${defaultUserPageSize}.`,
    example: defaultUserPageSize,
  })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description:
      'The `nextCursor` of the page before. Omit it for the first page.',
    example: openApiExamples.usersCursor,
  })
  @ApiOkResponse({
    type: UsersResponseDto.Output,
    description: 'One page of accounts, oldest first.',
    example: openApiResponseExamples.usersResponse,
  })
  @ApiBadRequestError({
    description:
      'The page size is outside 1–100, or the cursor is not one this route issued.',
  })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie or access token.',
  })
  @ApiForbiddenError({
    description: 'The signed-in account may not list accounts.',
  })
  async findAll(
    @Query() query: ListUsersQueryDto,
  ): Promise<{ users: User[]; nextCursor: string | null }> {
    const cursor = query.cursor ? decodeUsersCursor(query.cursor) : undefined;

    if (query.cursor !== undefined && !cursor) {
      throw new BadRequestException({
        errorCode: ErrorCode.validationFailed,
        details: [{ field: 'cursor', code: 'validation.invalid_value' }],
      });
    }

    const page = await this.users.list({ limit: query.limit, cursor });

    return {
      users: page.users,
      nextCursor: page.nextCursor ? encodeUsersCursor(page.nextCursor) : null,
    };
  }

  @Get(':id')
  @Can(UserPolicy, 'view', routeParam('id'))
  @ApiParam(userIdParam)
  @ApiOkResponse({
    type: UserDto.Output,
    description: 'The account with this id.',
    example: openApiResponseExamples.user,
  })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie or access token.',
  })
  @ApiForbiddenError({
    description: 'The signed-in account may not view this account.',
  })
  @ApiNotFoundError({ description: 'No account has this id.' })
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
  @ApiBadRequestError({
    description: 'The body does not name at least one known role.',
  })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie or access token.',
  })
  @ApiForbiddenError({
    description: 'The signed-in account may not change roles.',
  })
  @ApiNotFoundError({ description: 'No account has this id.' })
  async updateRoles(
    @Param('id') id: string,
    @Body() body: UpdateRolesDto,
    @CurrentUser() actor: User,
    @Req() request: Request,
  ): Promise<User> {
    if (!(await this.users.updateRoles(id, body.roles))) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.find(id);

    emitSecurityEvent(this.events, {
      type: SecurityEventType.rolesChanged,
      userId: id,
      ...clientDetails(request),
      metadata: { roles: body.roles, actorId: actor.id },
    });

    return updated;
  }

  private async find(id: string): Promise<User> {
    const user = await this.users.findById(id);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }
}
