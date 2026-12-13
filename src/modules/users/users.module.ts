import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from './entities/user.entity.js';
import { UserIdentityEntity } from './entities/user-identity.entity.js';
import { MeController } from './controllers/me.controller.js';
import { UsersController } from './controllers/users.controller.js';
import { UserPolicy } from './users.policy.js';
import { UsersRepository } from './users.repository.js';

/**
 * Accounts and the queries over them. The auth stack imports this module;
 * nothing else reaches the users table directly.
 */
@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, UserIdentityEntity])],
  controllers: [MeController, UsersController],
  providers: [UsersRepository, UserPolicy],
  exports: [UsersRepository],
})
export class UsersModule {}
