import {
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiParam,
} from '@nestjs/swagger';
import {
  ApiNotFoundError,
  ApiUnauthorizedError,
} from '../../../common/openapi/api-error-responses.js';
import { ApiKeysResponseDto, CreatedApiKeyDto } from '../dto/api-key.dto.js';
import {
  SecurityEventType,
  clientDetails,
  emitSecurityEvent,
} from '../events/security-events.js';
import { ApiKeyAuth } from '../providers/api-key-auth.provider.js';
import { SessionAuth } from '../providers/session-auth.provider.js';
import { ApiKeysRepository } from '../services/api-keys.repository.js';

const ONE_YEAR = 365 * 24 * 60 * 60 * 1000;

const apiKeyIdParam = {
  name: 'id',
  description: 'The public part of the key.',
  example: '0123456789abcdef',
};

/**
 * API keys, managed from the web app: long-lived secrets for scripts and
 * partner systems, which send them as bearer tokens.
 *
 * The routes accept `SessionAuth` alone, so keys are managed from the web
 * app: under `providers`, the credentials of any other provider count as
 * none, and a leaked key can neither create more keys nor revoke its owner's.
 */
@Authenticate({ providers: [SessionAuth] })
@Controller('auth/api-keys')
export class ApiKeysController {
  constructor(
    private readonly apiKeys: ApiKeysRepository,
    private readonly apiKeyAuth: ApiKeyAuth,
    private readonly events: EventEmitter2,
  ) {}

  /** Creates a key that expires in a year. The only response with the key. */
  @Post()
  @Can.Anyone()
  @ApiCreatedResponse({
    type: CreatedApiKeyDto.Output,
    description: 'The key, shown once. The table keeps only its hash.',
  })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie.',
  })
  async create(@CurrentUser('id') userId: string, @Req() request: Request) {
    const { key, id, hash } = this.apiKeyAuth.generate();
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + ONE_YEAR);
    await this.apiKeys.create({ id, userId, hash, createdAt, expiresAt });

    emitSecurityEvent(this.events, {
      type: SecurityEventType.apiKeyCreated,
      userId,
      ...clientDetails(request),
      metadata: { apiKeyId: id },
    });

    return { id, key, createdAt, expiresAt };
  }

  /** The account's keys, oldest first, without their secrets. */
  @Get()
  @Can.Anyone()
  @ApiOkResponse({
    type: ApiKeysResponseDto.Output,
    description: "The account's API keys, oldest first.",
  })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie.',
  })
  async list(@CurrentUser('id') userId: string) {
    const keys = await this.apiKeys.listByUser(userId);

    return keys.map(({ id, createdAt, expiresAt }) => ({
      id,
      createdAt,
      expiresAt,
    }));
  }

  /** Revokes a key from the next request on. Another account's key is a 404. */
  @Delete(':id')
  @HttpCode(204)
  @Can.Anyone()
  @ApiParam(apiKeyIdParam)
  @ApiNoContentResponse({ description: 'The key was revoked.' })
  @ApiUnauthorizedError({
    description: 'The request carried no valid session cookie.',
  })
  @ApiNotFoundError({ description: 'No key of this account has this id.' })
  async revoke(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Req() request: Request,
  ) {
    if (!(await this.apiKeys.revoke(id, userId))) {
      throw new NotFoundException('API key not found');
    }

    emitSecurityEvent(this.events, {
      type: SecurityEventType.apiKeyRevoked,
      userId,
      ...clientDetails(request),
      metadata: { apiKeyId: id },
    });
  }
}
