import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { CurrentUser, PasskeyService, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
} from '@nestjs/swagger';
import { ApiUnauthorizedError } from '../../../common/openapi/api-error-responses.js';
import type { User } from '../../users/users.types.js';
import {
  PasskeyAuthenticationDto,
  PasskeyRegistrationDto,
} from '../dto/passkey.dto.js';

/**
 * Passkeys (WebAuthn): a signed-in customer adds one to their account, and
 * anyone can sign in with one. The options carry a fresh challenge; the
 * answer is what the device signed. Both travel as the JSON the browser
 * reads and writes itself.
 */
@Controller('auth/passkeys')
export class PasskeyController {
  constructor(private readonly passkeyService: PasskeyService) {}

  /** Options for `navigator.credentials.create()`: a signed-in customer adds a passkey. */
  @Can.Anyone()
  @Post('registration/options')
  @HttpCode(200)
  @ApiOkResponse({ description: 'Passkey registration options.' })
  @ApiUnauthorizedError({ description: 'The request is not authenticated.' })
  registrationOptions(@CurrentUser() user: User) {
    return this.passkeyService.registrationOptions({
      id: user.id,
      name: user.email,
    });
  }

  /** Verifies the new passkey and saves it. A refusal is a 401. */
  @Can.Anyone()
  @Post('registration')
  @ApiCreatedResponse({ description: 'Passkey registered.' })
  @ApiUnauthorizedError({ description: 'The passkey was refused.' })
  async register(
    @CurrentUser() user: User,
    @Body() body: PasskeyRegistrationDto,
  ) {
    const passkey = await this.passkeyService.verifyRegistration(user.id, body);

    return { id: passkey.id, createdAt: passkey.createdAt };
  }

  /** The signed-in customer's passkeys, oldest first. */
  @Can.Anyone()
  @Get()
  @ApiOkResponse({ description: 'The passkeys of the signed-in customer.' })
  @ApiUnauthorizedError({ description: 'The request is not authenticated.' })
  async list(@CurrentUser() user: User) {
    const passkeys = await this.passkeyService.listPasskeys(user.id);

    return passkeys.map(({ id, createdAt, lastUsedAt }) => ({
      id,
      createdAt,
      lastUsedAt,
    }));
  }

  @Can.Anyone()
  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Passkey removed.' })
  @ApiUnauthorizedError({ description: 'The request is not authenticated.' })
  async remove(@CurrentUser() user: User, @Param('id') id: string) {
    await this.passkeyService.removePasskey(user.id, id);
  }

  /**
   * Anyone can ask to sign in: the browser offers the passkeys it holds for
   * the site. The response sets `__Host-passkey_tx`, which binds the answer
   * to this browser.
   */
  @Public()
  @Post('authentication/options')
  @HttpCode(200)
  @ApiOkResponse({ description: 'Passkey sign-in options.' })
  authenticationOptions() {
    return this.passkeyService.authenticationOptions();
  }

  /** Verifies the assertion and signs the browser in. */
  @Public()
  @Post('authentication')
  @HttpCode(200)
  @ApiOkResponse({ description: 'Signed in (session cookie set).' })
  @ApiUnauthorizedError({ description: 'The passkey was refused.' })
  async authenticate(@Body() body: PasskeyAuthenticationDto) {
    const result = await this.passkeyService.authenticate(body);

    if (!result) {
      throw new UnauthorizedException('Passkey refused');
    }

    return { mfaRequired: result.session.mfa === 'pending' };
  }
}
