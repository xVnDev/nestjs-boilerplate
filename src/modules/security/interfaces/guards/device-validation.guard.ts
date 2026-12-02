/**
 * @file Device validation guard.
 *
 * Runs on every authenticated request. A verified token carrying a `did`
 * device-id claim is rejected with 401 unless that device is currently
 * registered and not revoked (`DEVICE_TOKEN.isActive`). Legacy tokens without
 * a `did` remain valid only until the migration grace window closes.
 */

import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TOKEN_ISSUER } from '../../../shared/ports/tokens.js';
import type { TokenIssuer } from '../../../shared/ports/token-issuer.port.js';
import type { TokenPayload } from '../../../auth/domain/types/token.types.js';
import {
  DEVICE_TOKEN,
  type DeviceTokenPort,
} from '../../domain/ports/device-token.port.js';

/** Config key for the legacy-token migration grace window (ms). */
export const DEVICE_BINDING_GRACE_MS_KEY = 'device.bindingGraceMs';

const DEFAULT_GRACE_MS = Number.MAX_SAFE_INTEGER;

function extractBearerToken(request: {
  headers?: Record<string, unknown>;
}): string {
  const header = request.headers?.authorization;
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value !== 'string') return '';
  return value.startsWith('Bearer ') ? value.slice(7) : '';
}

@Injectable()
export class DeviceValidationGuard implements CanActivate {
  public constructor(
    @Inject(DEVICE_TOKEN) private readonly devices: DeviceTokenPort,
    @Inject(TOKEN_ISSUER) private readonly tokenIssuer: TokenIssuer,
    @Optional() @Inject(ConfigService) private readonly config?: ConfigService,
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = extractBearerToken(request ?? {});
    // Not an authenticated request; downstream JWT guard handles auth.
    if (!token) return true;

    let verified: TokenPayload;
    try {
      verified = await this.tokenIssuer.verify(token);
    } catch {
      // Invalid/expired token: let JWT auth reject; don't double-fault here.
      return true;
    }

    const userId =
      typeof verified.userId === 'string' ? verified.userId : verified.sub;
    const did =
      typeof verified.did === 'string' && verified.did.length > 0
        ? verified.did
        : undefined;

    if (did !== undefined) {
      let active: boolean;
      try {
        active = await this.devices.isActive(String(userId), did);
      } catch {
        active = false; // fail closed
      }
      if (!active) throw new UnauthorizedException();
      return true;
    }

    // Legacy token without `did`: allowed only during migration grace window.
    if (this.isLegacyWithinGrace(verified)) return true;
    throw new UnauthorizedException();
  }

  private graceMs(): number {
    const configured = this.config?.get<number>(DEVICE_BINDING_GRACE_MS_KEY);
    if (typeof configured === 'number' && Number.isFinite(configured)) {
      return Math.max(0, configured);
    }
    return DEFAULT_GRACE_MS;
  }

  private isLegacyWithinGrace(payload: TokenPayload): boolean {
    const graceMs = this.graceMs();
    if (graceMs === DEFAULT_GRACE_MS) return true;
    const now = Date.now();
    let issuedAtMs = now;
    const iat = (payload as { iat?: unknown }).iat;
    if (typeof iat === 'number' && Number.isFinite(iat)) {
      issuedAtMs = iat > 1e12 ? iat : iat * 1000;
    } else if (typeof iat === 'string' && iat.trim().length > 0) {
      const n = Number(iat);
      if (Number.isFinite(n)) issuedAtMs = n > 1e12 ? n : n * 1000;
    }
    return issuedAtMs + graceMs > now;
  }
}
