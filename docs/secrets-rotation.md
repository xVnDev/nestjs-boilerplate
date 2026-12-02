# Secrets rotation runbook

This runbook covers versioned signing and encryption secrets. Secret values are
never written to logs, audit events, command output or this document.

## How versions work

- A secret is stored by purpose: `signing` (JWT RS256 keys) or `encryption`
  (field-level encryption keys).
- Every `rotate` publishes a new monotonic version and makes it active. Older
  versions stay readable so tokens and ciphertext created with them keep
  working.
- Signing versions are exposed as a JWT `kid` in the form
  `v<version>-<public-key-fingerprint>`. The active version signs new tokens;
  previous versions remain valid for verification during a grace window.
- The grace window is `SECRET_ROTATION_GRACE_MS` (default 24 hours). A previous
  signing version stops verifying when its replacement's age exceeds the grace
  window, or immediately after it is retired.
- `retire` removes one version. Retiring a version invalidates every token or
  ciphertext that depends on it.

## Prerequisites

1. Build the application so the CLI can load the compiled rotation service:

   ```bash
   npm run build
   ```

2. Configure the same environment as the application (`DATABASE_URL`,
   `SECRET_ROTATION_GRACE_MS`, key paths, and any encryption provider).
3. Set the secret value through a file, not a shell argument, so it does not
   land in shell history or process listings:

   ```bash
   chmod 600 keys/jwt-private-next.pem
   ```

The CLI requires the persistent secret store to be wired through
`ENCRYPTION_SERVICE`. When that provider is absent the application falls back
to the in-memory store, which is process-local and not suitable for rotation
across restarts.

## Rotate

Generate the replacement key pair with your normal key-management tooling, then
publish the private key:

```bash
npm run secrets:rotate -- rotate \
  --purpose signing \
  --value-file keys/jwt-private-next.pem
```

Output contains only the purpose and new version:

```text
rotated signing version 2
```

The command records a `secrets.rotate` audit event with
`metadata: { "version": 2 }`. The secret value is not included.

For an encryption key, use `--purpose encryption` and point `--value-file` at a
new high-entropy value. The value is encrypted at rest by the persistent store.

Do not use `--value` in shared environments; it exposes the secret to shell
history and process inspection.

## Grace window

1. Rotate the signing version.
2. Restart or roll the application so new tokens are signed with the new
   version. Old tokens continue to verify while the previous version is inside
   the grace window.
3. Confirm new tokens carry the new `v<version>-...` `kid` and old tokens still
   verify.
4. Wait at least the grace window plus the longest token lifetime before
   retiring the previous version. A shorter wait can invalidate still-valid
   refresh tokens.

## Retire

```bash
npm run secrets:rotate -- retire \
  --purpose signing \
  --version 1
```

Output:

```text
retired signing version 1
```

The command records a `secrets.retire` audit event with
`metadata: { "version": 1 }`. Tokens signed with the retired `kid` are rejected
immediately. There is no undo: re-publishing the same key creates a new version
and a new `kid`, so already-issued tokens still fail.

## Rollback

### Before retiring the previous version

If the new key is wrong or unavailable:

```bash
npm run secrets:rotate -- rotate \
  --purpose signing \
  --value-file keys/jwt-private-previous.pem
```

This publishes another version. Tokens signed with the previous `kid` are still
inside the grace window and keep verifying, while new tokens move to the
republished key.

### After retiring a version

Retirement is destructive. Restore the old key material from your secret
manager, publish it as a new version, and accept that tokens carrying the
retired `kid` remain invalid. If those sessions matter, force re-authentication
or use the normal logout/revocation flow.

## Operational checks

- Audit log: look for `secrets.rotate` and `secrets.retire` with only a
  `version` in `metadata`.
- Verification: decode a newly issued token and check that its `kid` starts
  with the expected `v<version>-`.
- Grace: confirm the previous version is still readable with
  `VersionedSecretStore.get(version, 'signing')` while the grace window is open.
- Coverage and conformance: run `npm run test:unit -- versioned-secret` and the
  secret rotation end-to-end suite.

## Troubleshooting

| Symptom                                                 | Check                                                                                                |
| :------------------------------------------------------ | :--------------------------------------------------------------------------------------------------- |
| `Cannot find module ... dist/app.module.js`             | Run `npm run build` before the CLI.                                                                  |
| Rotation reports success but does not survive a restart | The persistent store is not active; wire `DATABASE_URL` and `ENCRYPTION_SERVICE`.                    |
| Old tokens fail immediately after rotation              | The previous version was retired, or the grace window is zero.                                       |
| New tokens still use the old `kid`                      | The rotation version was not published or the application was not restarted.                         |
| CLI prints a secret                                     | Stop, rotate the exposed secret again, and report the incident. Never paste the value into an issue. |
