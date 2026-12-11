import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { User } from '../users.types.js';

/** The signed-in account, for a client that just signed in. */
@Controller('me')
export class MeController {
  @Get()
  @Can.Anyone()
  find(@CurrentUser() user: User): User {
    return user;
  }
}
