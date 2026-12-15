import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
  type KeyObject,
} from 'node:crypto';

/**
 * A tiny software authenticator for passkey e2e tests: one ES256 credential,
 * attestation `none`, and the CBOR the WebAuthn verifier reads. The browser's
 * job here is only to carry the options' challenge back in `clientDataJSON`.
 */
export interface VirtualAuthenticator {
  credentialId: string;
  userHandle: string;
  registration(
    challenge: string,
    rpId: string,
    origin: string,
    counter: number,
  ): Record<string, unknown>;
  assertion(
    challenge: string,
    rpId: string,
    origin: string,
    counter: number,
  ): Record<string, unknown>;
}

const concat = (...parts: Buffer[]): Buffer => Buffer.concat(parts);

const sha256 = (value: string | Buffer): Buffer =>
  createHash('sha256').update(value).digest();

/** The definite-length CBOR heads used by attestation objects and COSE keys. */
function head(major: number, length: number): Buffer {
  if (length < 24) {
    return Buffer.from([(major << 5) | length]);
  }
  if (length < 256) {
    return Buffer.from([(major << 5) | 24, length]);
  }

  const bytes = Buffer.alloc(3);
  bytes[0] = (major << 5) | 25;
  bytes.writeUInt16BE(length, 1);

  return bytes;
}

const cborInt = (value: number): Buffer =>
  value >= 0 ? head(0, value) : head(1, -1 - value);
const cborBytes = (value: Buffer): Buffer =>
  concat(head(2, value.length), value);
const cborText = (value: string): Buffer => {
  const bytes = Buffer.from(value, 'utf8');
  return concat(head(3, bytes.length), bytes);
};
const cborMap = (entries: [Buffer, Buffer][]): Buffer =>
  concat(
    head(5, entries.length),
    ...entries.map(([key, value]) => concat(key, value)),
  );

const counterBytes = (counter: number): Buffer => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(counter);
  return bytes;
};

export function virtualAuthenticator(userHandle: string): VirtualAuthenticator {
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
  const credential = randomBytes(32);
  const credentialId = credential.toString('base64url');

  const coseKey = cborMap([
    [cborInt(1), cborInt(2)], // kty: EC2
    [cborInt(3), cborInt(-7)], // alg: ES256
    [cborInt(-1), cborInt(1)], // crv: P-256
    [cborInt(-2), cborBytes(Buffer.from(jwk.x, 'base64url'))],
    [cborInt(-3), cborBytes(Buffer.from(jwk.y, 'base64url'))],
  ]);

  const clientData = (type: string, challenge: string, origin: string) =>
    Buffer.from(
      JSON.stringify({ type, challenge, origin, crossOrigin: false }),
      'utf8',
    );

  return {
    credentialId,
    userHandle,
    registration(challenge, rpId, origin, counter) {
      const idLength = Buffer.alloc(2);
      idLength.writeUInt16BE(credential.length);
      // UP + UV + AT: user present, user verified, attested credential included.
      const authData = concat(
        sha256(rpId),
        Buffer.from([0x45]),
        counterBytes(counter),
        Buffer.alloc(16), // aaguid
        idLength,
        credential,
        coseKey,
      );
      const attestationObject = cborMap([
        [cborText('fmt'), cborText('none')],
        [cborText('attStmt'), cborMap([])],
        [cborText('authData'), cborBytes(authData)],
      ]);

      return {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key',
        response: {
          clientDataJSON: clientData(
            'webauthn.create',
            challenge,
            origin,
          ).toString('base64url'),
          attestationObject: attestationObject.toString('base64url'),
          transports: ['internal'],
        },
      };
    },
    assertion(challenge, rpId, origin, counter) {
      // UP + UV: a user-verified assertion, with an advancing sign counter.
      const authData = concat(
        sha256(rpId),
        Buffer.from([0x05]),
        counterBytes(counter),
      );
      const data = clientData('webauthn.get', challenge, origin);
      const signature = sign(
        'sha256',
        concat(authData, sha256(data)),
        privateKey as KeyObject,
      );

      return {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key',
        response: {
          clientDataJSON: data.toString('base64url'),
          authenticatorData: authData.toString('base64url'),
          signature: signature.toString('base64url'),
          userHandle,
        },
      };
    },
  };
}
