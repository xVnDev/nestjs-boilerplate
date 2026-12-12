import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Optional,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Public } from '@nestjs/authentication';
import { MagicLinkService, HandoffService } from '@nestjs/authentication';
import type { Request } from 'express';
import type { MagicLinkRequest } from '@nestjs/authentication';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const emailSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  redirectTo: z.string().optional(),
  handoff: z
    .object({
      redirectUri: z.string().url(),
      codeChallenge: z.string().min(1),
      state: z.string().optional(),
    })
    .optional(),
});
class MagicLinkRequestDto extends createZodDto(emailSchema) {}

const consumeSchema = z.object({ token: z.string().min(1) });
class MagicLinkConsumeDto extends createZodDto(consumeSchema) {}

const codeSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  code: z.string().trim().min(1).max(32),
});
class MagicLinkCodeDto extends createZodDto(codeSchema) {}

const handoffSchema = z.object({
  token: z.string().min(1),
  redirectUri: z.string().url(),
  codeChallenge: z.string().min(1),
  state: z.string().optional(),
});
class MagicLinkHandOffDto extends createZodDto(handoffSchema) {}

const handoffExchangeSchema = z.object({
  code: z.string().min(1),
  codeVerifier: z.string().min(1),
  secondFactor: z
    .object({
      code: z.string().trim().min(1).max(32).optional(),
      recoveryCode: z.string().trim().min(1).max(64).optional(),
    })
    .optional(),
});
class HandoffExchangeDto extends createZodDto(handoffExchangeSchema) {}

/** Passwordless magic-link sign-in and browser-to-token handoff. */
@Controller('auth')
export class MagicLinkController {
  constructor(
    private readonly magicLinks: MagicLinkService,
    @Optional() private readonly handoffs?: HandoffService,
  ) {}

  /** Sends a magic sign-in link (and code when enabled). */
  @Public()
  @Post('magic-link')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'Magic link requested (response is generic).' })
  @ApiBadRequestResponse({ description: 'Invalid email.' })
  async request(@Body() body: MagicLinkRequestDto): Promise<{ ok: true }> {
    await this.magicLinks.create(body.email, {
      redirectTo: body.redirectTo,
      handoff: body.handoff,
    });
    return { ok: true };
  }

  /** Consumes a magic-link token and signs the browser in (session cookie). */
  @Public()
  @Post('magic-link/consume')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'Signed in (session cookie set).' })
  @ApiUnauthorizedResponse({
    description: 'Invalid, expired, or not-this-browser link.',
  })
  async consume(@Body() body: MagicLinkConsumeDto, @Req() req: Request) {
    const issued = await this.magicLinks.consume(body.token, {
      request: req as unknown as MagicLinkRequest,
    });
    if (!issued) {
      throw new UnauthorizedException('Invalid or expired link');
    }
    return {
      ok: true,
      redirectTo: issued.redirectTo,
      mfaRequired: issued.session.mfa === 'pending' ? true : undefined,
    };
  }

  /** Signs the browser in using the emailed code. */
  @Public()
  @Post('magic-link/code')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'Signed in (session cookie set).' })
  @ApiUnauthorizedResponse({ description: 'Invalid code.' })
  async consumeCode(@Body() body: MagicLinkCodeDto, @Req() req: Request) {
    const issued = await this.magicLinks.consumeCode(body.email, body.code, {
      request: req as unknown as MagicLinkRequest,
    });
    if (!issued) {
      throw new UnauthorizedException('Invalid or expired code');
    }
    return {
      ok: true,
      mfaRequired: issued.session.mfa === 'pending' ? true : undefined,
    };
  }

  /** Exchanges the emailed code for tokens (token clients). */
  @Public()
  @Post('token/code')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'Token pair issued.' })
  @ApiUnauthorizedResponse({ description: 'Invalid code.' })
  async exchangeCode(@Body() body: MagicLinkCodeDto, @Req() req: Request) {
    try {
      const issued = await this.magicLinks.exchangeCode(body.email, body.code, {
        request: req as unknown as MagicLinkRequest,
      });
      if (!issued) {
        throw new UnauthorizedException('Invalid or expired code');
      }
      return issued;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'mfa_required'
      ) {
        return { mfaRequired: true, methods: ['totp', 'recovery-code'] };
      }
      throw error;
    }
  }

  /** Hands a magic-link sign-in off to a token client (returns redirect with code). */
  @Public()
  @Post('magic-link/hand-off')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'Redirect URI with one-time handoff code.' })
  @ApiUnauthorizedResponse({ description: 'Invalid or expired link.' })
  async handOff(@Body() body: MagicLinkHandOffDto) {
    const redirect = await this.magicLinks.handOff(body.token, {
      redirectUri: body.redirectUri,
      codeChallenge: body.codeChallenge,
      state: body.state,
    });
    if (!redirect) {
      throw new UnauthorizedException('Invalid or expired link');
    }
    return redirect;
  }

  /** Exchanges a handoff code + PKCE verifier for tokens. */
  @Public()
  @Post('token/handoff')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'Token pair issued.' })
  @ApiUnauthorizedResponse({ description: 'Invalid handoff code/verifier.' })
  async exchangeHandoff(@Body() body: HandoffExchangeDto) {
    if (!this.handoffs) {
      throw new BadRequestException('Handoff is not configured');
    }
    try {
      const issued = await this.handoffs.exchange(
        body.code,
        body.codeVerifier,
        {
          secondFactor: body.secondFactor,
        },
      );
      if (!issued) {
        throw new UnauthorizedException('Invalid or expired code');
      }
      return issued;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'mfa_required'
      ) {
        return { mfaRequired: true, methods: ['totp', 'recovery-code'] };
      }
      throw error;
    }
  }
}
