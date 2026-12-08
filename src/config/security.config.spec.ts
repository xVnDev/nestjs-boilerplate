import { securityHeadersConfig } from './security.config.js';

describe('securityHeadersConfig', () => {
  it('keeps every browser protection enabled', () => {
    expect(securityHeadersConfig).toMatchObject({
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      xContentTypeOptions: true,
      xDnsPrefetchControl: { allow: false },
      xDownloadOptions: true,
      xPermittedCrossDomainPolicies: { permittedPolicies: 'none' },
      xPoweredBy: true,
      xXssProtection: true,
    });
  });

  it('sends a transport and referrer policy', () => {
    expect(securityHeadersConfig).toMatchObject({
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      strictTransportSecurity: {
        maxAge: 31_536_000,
        includeSubDomains: true,
        preload: false,
      },
    });
  });

  it('blocks framing in the CSP and the legacy header', () => {
    expect(securityHeadersConfig.xFrameOptions).toEqual({ action: 'deny' });
    expect(
      securityHeadersConfig.contentSecurityPolicy.directives,
    ).toMatchObject({ frameAncestors: ["'none'"] });
  });

  it('allows the script sources the Scalar reference needs', () => {
    expect(
      securityHeadersConfig.contentSecurityPolicy.directives.scriptSrc,
    ).toEqual(["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net']);
  });
});
