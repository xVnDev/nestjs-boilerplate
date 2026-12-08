import type { SecurityHeadersOptions } from '@nestjs/common';

/** Serves the bundle that boots the Scalar API reference. */
const apiReferenceCdn = 'https://cdn.jsdelivr.net';

/**
 * Headers `app.useSecurityHeaders()` sets on every response.
 *
 * The values start from the Helmet 8 defaults Nest ships and make the policy
 * stricter where this app can afford it (no framing at all) and looser only
 * where the Scalar reference needs it: its bundle comes from jsDelivr and its
 * bootstrap is an inline module.
 *
 * @see https://docs.nestjs.com/security/helmet
 */
export const securityHeadersConfig = {
  contentSecurityPolicy: {
    directives: {
      scriptSrc: ["'self'", "'unsafe-inline'", apiReferenceCdn],
      frameAncestors: ["'none'"],
    },
  },
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  strictTransportSecurity: {
    maxAge: 31_536_000,
    includeSubDomains: true,
    preload: false,
  },
  xContentTypeOptions: true,
  xDnsPrefetchControl: { allow: false },
  xDownloadOptions: true,
  xFrameOptions: { action: 'deny' },
  xPermittedCrossDomainPolicies: { permittedPolicies: 'none' },
  xPoweredBy: true,
  xXssProtection: true,
} as const satisfies SecurityHeadersOptions;
