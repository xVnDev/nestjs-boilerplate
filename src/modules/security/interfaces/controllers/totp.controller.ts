import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  NotFoundException,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { EnrollTotpUseCase } from '../../application/use-cases/enroll-totp.use-case.js';
import { ToggleTotpUseCase } from '../../application/use-cases/toggle-totp.use-case.js';
import { EnrollTotpDto } from '../dto/enroll-totp.dto.js';
import { ToggleTotpDto } from '../dto/toggle-totp.dto.js';

@ApiTags('mfa')
@Controller('mfa/totp')
export class TotpController {
  public constructor(
    private readonly enrollUseCase: EnrollTotpUseCase,
    private readonly toggleUseCase: ToggleTotpUseCase,
  ) {}

  @Post('enroll')
  @HttpCode(200)
  public async enroll(
    @Req() req?: any,
    @Body() dto?: EnrollTotpDto,
  ): Promise<any> {
    let request = req;
    let body = dto;
    if (
      body === undefined &&
      request &&
      request.userId !== undefined
    ) {
      body = request;
      request = undefined;
    }
    const userId =
      request?.user?.userId ??
      request?.user?.id ??
      (body as any)?.userId ??
      '';
    const result = await this.enrollUseCase.execute({ userId });
    return {
      secret: result.secret,
      uri: result.uri ?? result.otpauthUrl,
      otpauthUrl: result.otpauthUrl ?? result.uri,
      requiresConfirmation: result.requiresConfirmation,
      recoveryCodes: result.recoveryCodes ?? [],
    };
  }

  @Post('toggle')
  @HttpCode(200)
  public async toggle(
    @Req() req?: any,
    @Body() dto?: ToggleTotpDto,
  ): Promise<any> {
    let request = req;
    let body = dto;
    if (
      body === undefined &&
      request &&
      (request.token !== undefined || request.code !== undefined)
    ) {
      body = request;
      request = undefined;
    }
    const userId =
      request?.user?.userId ??
      request?.user?.id ??
      (body as any)?.userId ??
      '';
    const token = (body as any)?.token ?? (body as any)?.code ?? '';
    const result: any = await this.toggleUseCase.execute({ userId, token });
    const kind = result?.kind ?? result?.status ?? result?.type;
    if (kind === 'invalidCode') {
      throw new BadRequestException();
    }
    if (kind === 'notEnrolled') {
      throw new NotFoundException();
    }
    return { success: true, enabled: result.enabled };
  }
}