import { Test } from '@nestjs/testing';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { DomainExceptionFilter } from '../src/common/filters/index.js';
import { UserModule } from '../src/modules/user/user.module.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { TOKEN_ISSUER } from '../src/modules/shared/ports/tokens.js';
import type { TokenIssuer } from '../src/modules/shared/ports/token-issuer.port.js';
import { isDatabaseConfigured } from "../src/common/config/database.config.js";
import { PersistenceModule } from "../src/modules/shared/infrastructure/persistence/persistence.module.js";

describe('Admin protection (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let userToken: string;
  let noRoleToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        UserModule,
        AuthModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new DomainExceptionFilter());
    await app.init();
    const issuer = app.get(TOKEN_ISSUER) as TokenIssuer;
    adminToken = await issuer.issueAccessToken({
      sub: 'admin:prot',
      userId: 'admin-prot',
      email: 'admin@example.com',
      roles: ['admin'],
    });
    userToken = await issuer.issueAccessToken({
      sub: 'user:prot',
      userId: 'user-prot',
      email: 'user@example.com',
      roles: ['user'],
    });
    noRoleToken = await issuer.issueAccessToken({
      sub: 'none:prot',
      userId: 'none-prot',
      email: 'none@example.com',
      roles: [],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const routes: Array<{ method: 'get' | 'post' | 'patch' | 'delete'; path: string }> = [
    { method: 'get', path: '/admin/users/00000000-0000-0000-0000-000000000000' },
    { method: 'post', path: '/admin/users' },
  ];

  it('admin token succeeds on sample route', async () => {
    await request(app.getHttpServer())
      .get('/admin/users/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404); // not 403; missing id -> 404
  });

  it('user token gets 403', async () => {
    await request(app.getHttpServer())
      .get('/admin/users/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);
  });

  it('no-role token gets 403', async () => {
    await request(app.getHttpServer())
      .get('/admin/users/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${noRoleToken}`)
      .expect(403);
  });
});
