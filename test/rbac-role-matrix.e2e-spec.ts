import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ConfigService } from '@nestjs/config';
import { INestApplication } from '@nestjs/common';
import {
  Controller,
  Get,
  UseGuards,
} from '@nestjs/common';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { JwtAuthGuard } from '../src/modules/auth/interfaces/guards/jwt-auth.guard.js';
import { RolesGuard } from '../src/modules/auth/interfaces/guards/roles.guard.js';
import { Roles } from '../src/modules/auth/interfaces/decorators/roles.decorator.js';
import { TOKEN_ISSUER } from '../src/modules/shared/ports/tokens.js';
import type { TokenIssuer } from '../src/modules/shared/ports/token-issuer.port.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';

@Controller('rbac-test')
class RbacTestController {
  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  adminRoute() {
    return { ok: true };
  }

  @Get('user')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user')
  userRoute() {
    return { ok: true };
  }
}

describe('RBAC role matrix (e2e)', () => {
  let app: INestApplication;
  let issuer: TokenIssuer;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        AuthModule,
      ],
      controllers: [RbacTestController],
    }).compile();
    app = moduleRef.createNestApplication();
    const configService = app.get(ConfigService);
    app.useGlobalPipes();
    await app.init();
    issuer = app.get(TOKEN_ISSUER);
  });

  afterAll(async () => {
    await app.close();
  });

  async function token(roles: string[]) {
    return issuer.issueAccessToken({
      sub: 'sub-1',
      userId: 'user-1',
      email: 'user@example.com',
      roles,
    });
  }

  it('admin token reaches both routes', async () => {
    const t = await token(['admin']);
    await request(app.getHttpServer())
      .get('/rbac-test/admin')
      .set('Authorization', `Bearer ${t}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/rbac-test/user')
      .set('Authorization', `Bearer ${t}`)
      .expect(200);
  });

  it('user token reaches only user route', async () => {
    const t = await token(['user']);
    await request(app.getHttpServer())
      .get('/rbac-test/admin')
      .set('Authorization', `Bearer ${t}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/rbac-test/user')
      .set('Authorization', `Bearer ${t}`)
      .expect(200);
  });

  it('no roles gets 403 on both', async () => {
    const t = await token([]);
    await request(app.getHttpServer())
      .get('/rbac-test/admin')
      .set('Authorization', `Bearer ${t}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/rbac-test/user')
      .set('Authorization', `Bearer ${t}`)
      .expect(403);
  });

  it('default deny when claims missing', async () => {
    const t = await token([]);
    // token with no roles claim by omitting
    const t2 = await issuer.issueAccessToken({
      sub: 'sub-2',
      userId: 'user-2',
      email: 'user2@example.com',
    });
    await request(app.getHttpServer())
      .get('/rbac-test/admin')
      .set('Authorization', `Bearer ${t2}`)
      .expect(403);
    void t;
  });
});
