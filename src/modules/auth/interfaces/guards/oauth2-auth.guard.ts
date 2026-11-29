/**
 * @file OAuth2 authentication guard.
 */

import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class OAuth2AuthGuard extends AuthGuard('oauth2') {}

export const OAuth2Guard = OAuth2AuthGuard;
