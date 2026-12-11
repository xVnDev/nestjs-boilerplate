import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import type { User } from '../users.types.js';
import { UpdateRolesDto } from '../dto/update-roles.dto.js';
import { routeParam } from '../../../common/utils/route-param.util.js';
import { UserPolicy } from '../users.policy.js';
import { UsersRepository } from '../users.repository.js';

/**
 * Accounts for the staff pages. The policy decides who sees the listing, who
 * sees one account, and who changes roles; the routes only read and write.
 */
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersRepository) {}

  @Get()
  @Can(UserPolicy, 'viewAll')
  async findAll(): Promise<{ users: User[] }> {
    return { users: await this.users.list() };
  }

  @Get(':id')
  @Can(UserPolicy, 'view', routeParam('id'))
  findOne(@Param('id') id: string): Promise<User> {
    return this.find(id);
  }

  @Patch(':id/roles')
  @Can(UserPolicy, 'update')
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
