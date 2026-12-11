import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { Public, SignInService } from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import { SignInDto } from '../dto/sign-in.dto.js';
import { SignUpDto } from '../dto/sign-up.dto.js';
import { CredentialsService } from '../services/credentials.service.js';

/** What every route that answers with an account returns. */
interface UserResponse {
  user: User;
}

/** One answer for a wrong address and a wrong password: neither reveals which. */
const invalidCredentials = (): UnauthorizedException =>
  new UnauthorizedException('Invalid email or password');

/**
 * Signing up and signing in with an email address and a password.
 *
 * Browsers get an `HttpOnly` session cookie, set by `SignInService` on this
 * response. Every route here is `@Public()`: signing in is what a guest does.
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly signInService: SignInService,
  ) {}

  /** Creates an account and signs the browser in. */
  @Public()
  @Post('sign-up')
  async signUp(@Body() body: SignUpDto): Promise<UserResponse> {
    const user = await this.credentials.register(body);
    await this.signInService.signIn(user.id, { method: 'password' });

    return { user };
  }

  /** Signs the browser in, replacing any previous session. */
  @Public()
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(@Body() body: SignInDto): Promise<UserResponse> {
    const user = await this.credentials.verify(body.email, body.password);

    if (!user) {
      throw invalidCredentials();
    }

    await this.signInService.signIn(user.id, { method: 'password' });

    return { user };
  }
}
