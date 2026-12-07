import { registerAs } from '@nestjs/config';
import { z } from 'zod';

export const nodeEnvs = ['development', 'test', 'production'] as const;

export type NodeEnv = (typeof nodeEnvs)[number];

export interface AppConfig {
  env: NodeEnv;
  name: string;
  port: number;
  host: string;
  apiPrefix: string;
  corsEnabled: boolean;
  corsOrigins: string[];
  shutdownHooks: boolean;
}

export const appConfig = registerAs('app', (): AppConfig => ({
  env: z.enum(nodeEnvs).catch('development').parse(process.env.NODE_ENV),
  name: process.env.APP_NAME ?? 'nestjs-boilerplate',
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  apiPrefix: process.env.API_PREFIX ?? 'api',
  corsEnabled: z.stringbool().default(true).parse(process.env.CORS_ENABLED),
  corsOrigins: (process.env.CORS_ORIGINS ?? '*')
    .split(',')
    .map((origin) => origin.trim()),
  shutdownHooks: z.stringbool().default(true).parse(process.env.SHUTDOWN_HOOKS),
}));
