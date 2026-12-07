import { registerAs } from '@nestjs/config';
import type { ObserveOptions } from '@nestjs/observe';

// The credentials stay undefined when they are absent, so the app module can
// register the Observe module only when both are set.
export const observeConfig = registerAs<ObserveOptions>('observe', () => ({
  appKey: process.env.OBSERVE_APP_KEY,
  appSecret: process.env.OBSERVE_APP_SECRET,
  serviceId: process.env.OBSERVE_SERVICE_ID ?? 'nestjs-boilerplate',
}));
