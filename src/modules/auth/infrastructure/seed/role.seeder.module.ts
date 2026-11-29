/**
 * @file Role seeder module.
 */

import { Module } from '@nestjs/common';
import { RoleSeeder } from './role.seeder.js';

@Module({
  providers: [RoleSeeder],
  exports: [RoleSeeder],
})
export class RoleSeederModule {}
