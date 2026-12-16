# Commit encrypted .env files with confidence

### @asafarim/envage TS Package

> **Secure, age-based encryption for `.env` files across monorepo environments.**

`envage` lets you safely commit encrypted `.env` files to Git while keeping the
decrypted secrets out of version control. It uses the battle-tested
[age](https://age-encryption.org) encryption format — the same tool used by
Go, Rust, and DevSecOps toolchains worldwide.

---

## Features

- 🔐 **age encryption** — uses `age-encryption` (pure TypeScript, no native deps)
- 🌍 **Multi-environment** — `dev`, `staging`, `prod`, any custom names, or `root` for a plain `.env` file
- 📁 **Monorepo-aware** — encrypt/decrypt all apps at once with `--all`
- 👥 **Team recipients** — independent identities decrypt shared ciphertext; no private-key sharing
- 🔁 **Key rotation & recovery** — verify identities, preview with `--dry-run`, rotate atomically, recover after interruptions
- 🔑 **Key or passphrase** — supports X25519 keypairs and passphrase-based encryption
- 🛡 **Git-safe** — auto-updates `.gitignore`; warns if you stage a decrypted file
- ✅ **Production guard** — interactive confirmation required to decrypt `prod` files
- 🧩 **Programmatic API** — use as a library in your own scripts
- 📦 **pnpm / monorepo friendly** — works seamlessly with pnpm workspaces

---

## Compatibility

Requires Node.js 20 or newer. Envage has no React dependency or peer-version
restriction and works in React 18 and React 19 project tooling. Its CLI and
filesystem API run in Node.js, outside browser-rendered components. The demo
uses React 18, with a separate React 19 build in CI. The demo defaults to dark
mode, remembers your theme choice, and includes CLI/API team-recipient examples
and a Roadmap linked to the current milestone.

## Installation

```bash
# In your monorepo root
pnpm add -D @asafarim/envage

# Or globally
pnpm add -g @asafarim/envage
```

---

## Quick Start

### 1. Generate a keypair

```bash
npx envage init-key
```

This creates:
```
.age/key.txt   ← private key (mode 0600, gitignored automatically)
.age/key.pub   ← public key  (safe to share with teammates)
```

### 2. Add your app folders to the config

`init-key` also creates `envage.config.json` in the same folder when there is none
(an existing file is never changed):

```json
{
  "apps": ["."],
  "envs": ["production", "root"],
  "keyFile": ".age/key.txt",
  "keyPubFile": ".age/key.pub"
}
```

Edit it for your repository:

- `apps`: folders relative to the root. `"."` is the root itself; add your own, for example `[".", "apps/web", "packages/*"]`.
- `envs`: `"root"` is the plain `.env` file; any other name `<env>` is `.env.<env>` (`"production"` is `.env.production`).

The steps below use this edited config. Only the listed `envs` appear in `status` and are re-encrypted when recipients change, so list every environment you encrypt:

```json
{
  "apps": [".", "apps/web", "apps/admin", "packages/api"],
  "envs": ["root", "dev", "staging", "prod"],
  "keyFile": ".age/key.txt",
  "keyPubFile": ".age/key.pub"
}
```

### 3. Encrypt your env files

```bash
# Encrypt a single app/env
npx envage encrypt apps/web --env dev

# Encrypt all apps at once
npx envage encrypt --all --env prod

# Encrypt plain .env files across all apps (one environment per invocation)
npx envage encrypt --all --env root
```

### 4. Check status

```bash
npx envage status
```

```
apps/web
  dev        🔒 encrypted
  staging    🔒 encrypted
  prod       🔒 encrypted

apps/admin
  dev        🔓 decrypted (not yet encrypted)
  prod       🔒 encrypted

packages/api
  dev        🔒 encrypted
  prod       🔒 encrypted

9 entries — 8 encrypted  1 decrypted
```

### 5. Decrypt on a new machine

```bash
# Restore your own private identity from secure backup, or have an authorized
# teammate add your new public recipient (see Team encryption below).
npx envage decrypt apps/web --env dev

# Decrypt all at once
npx envage decrypt --all --env dev
```

---

## CLI Reference

### `envage init-key`

Generate a new age X25519 keypair and, when the current folder has no
`envage.config.json`, create a starter one that points at the new key files.

```bash
envage init-key [--output <folder>] [--no-config]
```

| Option | Default | Description |
|--------|---------|-------------|
| `--output` | `.age` | Output folder for `key.txt` and `key.pub` |
| `--no-config` | — | Do not create `envage.config.json` |

---

### `envage encrypt`

Encrypt `.env.<env>` → `.env.<env>.age` (or `.env` → `.env.age` when `--env root`).

```bash
envage encrypt [path] [options]
```

| Option | Default | Description |
|--------|---------|-------------|
| `--env` | `dev` | Environment name |
| `--key` | auto-detected | Path to age key file |
| `--passphrase` | — | Passphrase (prompted if omitted) |
| `--all` | — | Encrypt all apps in `envage.config.json` |

**Examples:**
```bash
envage encrypt apps/web --env dev
envage encrypt apps/web --env prod --key .age/key.txt
envage encrypt --all --env staging
envage encrypt apps/web --env dev --passphrase "my secret"

# Root env — targets the plain .env file (no suffix)
envage encrypt apps/portal --env root
envage encrypt --all --env root
```

---

### `envage decrypt`

Decrypt `.env.<env>.age` → `.env.<env>` (or `.env.age` → `.env` when `--env root`).

```bash
envage decrypt [path] [options]
```

| Option | Default | Description |
|--------|---------|-------------|
| `--env` | `dev` | Environment name |
| `--key` | auto-detected | Path to age private key file |
| `--passphrase` | — | Passphrase |
| `--all` | — | Decrypt all apps in `envage.config.json` |

> ⚠️ Decrypting `prod` or `production` environments always prompts for
> manual confirmation.

**Examples:**
```bash
envage decrypt apps/web --env dev
envage decrypt --all --env prod

# Root env — targets .env.age → .env
envage decrypt apps/portal --env root
envage decrypt --all --env root
```

---

### `envage recipient add/list/remove`

Manage team membership and re-encrypt every existing configured ciphertext.
`add` and `remove` take one complete public recipient plus optional `--key <identity-file>`.
See [Team encryption](#team-encryption-v050) for configuration, recovery, and revocation limits.

### `envage key verify/rotate/recover`

Verify, rotate, and recover encryption identities. See
[Key rotation & recovery](#key-rotation--recovery-v053) for the full workflow.

```bash
envage key verify [--key <identity-file>]
envage key rotate --all [--key <identity-file>] [--new-key <identity-file>] [--dry-run]
envage key recover
```

| Command / option | Description |
|------------------|-------------|
| `key verify` | Read-only: decrypt every configured ciphertext in memory and report pass/fail per file. Exits `1` if any file fails or the identity is not a configured recipient |
| `key rotate --all` | Replace an identity and re-encrypt every configured ciphertext. `--all` is required |
| `--key` | Outgoing identity (default: `keyFile` from config) |
| `--new-key` | Replacement identity file (default: generate a new one) |
| `--dry-run` | Report the intended changes without writing any file, lock, or key |
| `key recover` | Restore every original from a leftover `.envage-recovery-*` manifest and remove the stale lock |

### `envage status`

Show encryption status for all configured apps and environments.

```bash
envage status [path]
```

| Option | Description |
|--------|-------------|
| `--env` | Filter output to a single environment |

---

## Configuration — `envage.config.json`

`envage init-key` creates a starter file at the root of your repository; you can also write it by hand:

```json
{
  "apps": [
    "apps/web",
    "apps/admin",
    "packages/api"
  ],
  "envs": ["dev", "staging", "prod"],
  "keyFile": ".age/key.txt",
  "keyPubFile": ".age/key.pub"
}
```

### Root env — plain `.env` files

Use `"root"` as an env name to target the bare `.env` file (no suffix) in each app folder.
This is useful for projects that already use a single `.env` and don't want to rename it.

```json
{
  "apps": [".", "apps/web", "apps/admin", "packages/api"],
  "envs": ["root", "dev", "staging", "prod"],
  "keyFile": ".age/key.txt"
}
```

| env name | plaintext file | encrypted file |
|----------|---------------|----------------|
| `root` | `.env` | `.env.age` |
| `dev` | `.env.dev` | `.env.dev.age` |
| `staging` | `.env.staging` | `.env.staging.age` |
| `prod` | `.env.prod` | `.env.prod.age` |

### Glob patterns in `apps`

App entries may use glob patterns, which are expanded against the filesystem
to the matching **directories** that exist. This is handy for monorepos where
you don't want to list every package by hand.

```json
{
  "apps": [".", "apps/*", "packages/*"],
  "envs": ["root", "production"],
  "keyFile": ".age/key.txt",
  "keyPubFile": ".age/key.pub"
}
```

- `*` matches a single path segment (e.g. `apps/*` → `apps/web`, `apps/admin`).
- `**` matches nested directories at any depth.
- Only existing directories are matched; files are ignored.
- Non-glob entries (like `.` or `apps/web`) are kept as-is, even if the folder
  does not exist yet.
- Results are de-duplicated, so overlapping patterns are safe.

### Config fields

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `apps` | `string[]` | `[]` | App folder paths (relative to cwd). Supports glob patterns (see below) |
| `envs` | `string[]` | `["dev","staging","prod"]` | Environment names to manage |
| `keyFile` | `string` | `.age/key.txt` | Path to private key |
| `keyPubFile` | `string` | `.age/key.pub` | Path to public key |
| `recipients` | `string[]` | omitted | Public age recipients; omission keeps legacy single-key mode |

---

## Programmatic API

```typescript
import {
  encryptEnv,
  decryptEnv,
  generateKeyPair,
  generateKeyPairToFolder,
  getEnvStatus,
  initConfig,
  loadConfig,
  resolveApps,
  ensureGitignore,
  updateRecipient,
  verifyKey,
  rotateKey,
  recoverInterrupted,
} from "@asafarim/envage";

// Generate a keypair
const { identity, recipient } = await generateKeyPair();

// Write keypair to disk
await generateKeyPairToFolder(".age");

// Encrypt a named env file (.env.dev → .env.dev.age)
await encryptEnv({
  folder: "apps/web",
  env: "dev",
  keyFile: ".age/key.txt",
});

// Encrypt the root env (.env → .env.age)
await encryptEnv({
  folder: "apps/portal",
  env: "root",
  keyFile: ".age/key.txt",
});

// Passphrase-based encryption
await encryptEnv({
  folder: "apps/web",
  env: "dev",
  passphrase: "my-secret-passphrase",
});

// Decrypt a named env file (.env.dev.age → .env.dev)
await decryptEnv({
  folder: "apps/web",
  env: "dev",
  keyFile: ".age/key.txt",
});

// Decrypt the root env (.env.age → .env)
await decryptEnv({
  folder: "apps/portal",
  env: "root",
  keyFile: ".age/key.txt",
});

// Create a starter envage.config.json if there is none (an existing file is kept)
const { created } = await initConfig();

// Expand app globs ("apps/*") to actual folder paths
const config = await loadConfig();
const folders = await resolveApps(config);
// → ["/repo/apps/web", "/repo/apps/admin", ...]

// Check status (globs in config are expanded automatically)
const statuses = await getEnvStatus(config);
statuses.forEach((s) => {
  console.log(`${s.folder} [${s.env}]: encrypted=${s.encrypted} decrypted=${s.decrypted}`);
});

// Ensure .gitignore rules are present
await ensureGitignore();

// Check an identity against every configured ciphertext (read-only)
const { ok, failed, missing } = await verifyKey({ keyFile: ".age/key.txt" });

// Preview, then rotate to a generated (or supplied: newKeyFile) identity
const plan = await rotateKey({ dryRun: true });
const rotated = await rotateKey(); // → { files, archivedKey, newRecipient, ... }

// Restore originals after an interrupted update
await recoverInterrupted();
```

---

## Team encryption (v0.5.0)

Each teammate runs `envage init-key` locally and shares **only** their public
`key.pub`. Keep private identities on their owner's machine or in a secure backup.
An existing authorized member can onboard another public recipient:

```bash
envage recipient add age1... --key .age/key.txt
envage recipient list
envage recipient remove age1... --key .age/key.txt
```

Replace `age1...` with a complete age X25519 public key. Commands run from the
project root and require an existing `envage.config.json` with nonempty `apps`
and `envs`. Add/remove re-encrypt **all existing ciphertext** in those configured
slots, including glob-expanded apps and `root` environments. Unconfigured files
are outside their scope. Missing ciphertext is skipped. Passphrase-encrypted or
undecryptable files abort the entire operation before replacements begin.

Public recipients are saved in the versioned config:

```json
{
  "apps": [".", "apps/*"],
  "envs": ["root", "dev", "prod"],
  "keyFile": ".age/key.txt",
  "recipients": ["age1...", "age1..."]
}
```

Commit the updated config and ciphertext together. Ordinary CLI encryption uses
configured recipients, even when `--key` is supplied, and needs no private key.
An explicit `--passphrase` selects passphrase encryption instead. Configs without
`recipients` keep the legacy single-key behavior. The first `recipient add`
retains the supplied identity's public key as the initial authorized member.
Duplicate, invalid, unknown, or last-recipient removal requests fail safely.

The programmatic API accepts explicit public recipients:

```ts
await encryptEnv({ folder: "apps/web", env: "dev", recipients: [alicePublic, bobPublic] });
await updateRecipient("add", bobPublic, { cwd: projectRoot, keyFile: ".age/key.txt" });
```

`encryptEnv` does not load config automatically; pass `config.recipients` yourself.
Recipient changes decrypt only in memory, never to plaintext files. Replacements
use same-directory temporary files and atomic renames. On a write failure,
completed replacements are rolled back. Multi-file replacement is **not** one
filesystem transaction: do not run concurrent encryption/config writers. A lock
prevents concurrent recipient updates. Originals and a manifest are saved in a
private `.envage-recovery-*` directory until success or successful rollback.
After a process interruption or failed rollback, stop all writers and run
`envage key recover`: it restores **every** original listed in that directory's
`manifest.json`, then removes the recovery directory and `envage.config.json.lock`.
Run `envage key verify` afterwards. Never commit these recovery artifacts. Keep a secure backup or clean Git checkpoint before changes.

Removing a recipient blocks access to the newly encrypted files only. Old Git
history, ciphertext copies, and previously learned secrets remain accessible.
Rotate underlying API credentials separately if access must be revoked.

---

## Key rotation & recovery (v0.5.3)

![Animated walkthrough of envage key verify, rotate --dry-run, rotate and recover](docs/key-rotation.svg)

Rotate your age **encryption identity** when it may be exposed (a lost laptop,
a leaked backup, a departing machine) or on a regular schedule.

```bash
# 1. Check that your identity decrypts every configured file (read-only)
envage key verify

# 2. Preview the rotation: nothing is written, no secrets are printed
envage key rotate --all --dry-run

# 3. Rotate: generate a new identity and re-encrypt every configured file
envage key rotate --all
#    …or rotate to an identity you created and backed up beforehand
envage key rotate --all --new-key /secure/new-key.txt

# 4. Confirm, then commit the ciphertext (and envage.config.json) together
envage key verify
git add -A '*.age' envage.config.json && git commit -m "chore: rotate envage key"
```

What `key rotate --all` does, in this order, so that no step can lose data:

1. **Verify first.** Every configured ciphertext must decrypt with the outgoing
   identity. An invalid identity, a corrupt file, or a passphrase-encrypted file
   aborts the rotation before anything is written.
2. **Re-encrypt in memory.** Each file is re-encrypted to the new recipients and
   decrypted again with the new identity to prove the result before any write.
   Plaintext never touches disk and is zeroed after use.
3. **Archive the old identity.** A copy goes to `<key folder>/retired/key-<timestamp>.txt`
   (mode `0600`, with a `.gitignore` of `*` so it is never committed).
4. **Swap atomically.** The key file (`keyFile`), its public key (`keyPubFile`),
   every ciphertext, and the `recipients` in config are replaced in one
   transaction under `envage.config.json.lock`. Any failed write rolls back
   everything already replaced.

With `recipients` configured, only the outgoing identity's recipient is replaced;
teammates stay authorized and keep their own keys. Teammates who rotate do the
same with `--key` pointing at their own identity. In legacy single-key mode
(no `recipients`), the config is left unchanged and the new `key.txt`/`key.pub`
are used automatically.

### Failure recovery

If a rotation or recipient update is killed mid-write, or a rollback fails,
backups of every original (ciphertext, key files, config) stay in a private
`.envage-recovery-*` directory, and further updates are refused. Stop all envage
processes, then:

```bash
envage key recover   # restore every original listed in manifest.json
envage key verify    # confirm everything decrypts with your identity
```

The recovery directory can contain your **previous private key**: it is
Git-ignored, and `key recover` deletes it once restoration succeeds.

### Secure backup

- Back up each private identity (`.age/key.txt`) **offline**, in a password manager
  or an encrypted vault, never in the repository or next to the ciphertext.
- After a rotation, back up the new `key.txt` at once, before you delete anything.
- Keep a retired key only while you still need to decrypt old Git history, then
  delete it from `.age/retired/` and from your backups.
- Prefer an extra recipient (a recovery key kept offline, added with
  `envage recipient add`) over sharing one private key between people.

### Compromised key

1. Run `envage key rotate --all` (or `--new-key` with a fresh offline identity).
2. Commit and push the new ciphertext and config; teammates pull it.
3. **Delete the retired key** from `.age/retired/` and from every backup.
4. **Rotate the underlying secrets** (API tokens, database passwords, …) at
   their providers, then encrypt the new values.

> **Encryption-key rotation ≠ credential rotation.** `envage key rotate` changes
> which age identity can decrypt your files *from now on*. It does not change the
> secrets inside them. Anyone who held the old key can still decrypt old commits,
> ciphertext copies, and anything they already read. If a key was compromised,
> treat every secret it protected as leaked and rotate it at its source.

### Compatibility

- Existing configs work unchanged: `recipients` stays optional, and rotation keeps
  a legacy config in legacy mode.
- Rotated files are standard age files; any age client with the new identity can
  decrypt them.
- Paths in output use `/` on every platform. Replacements use same-directory
  temporary files and `rename`, which replaces the target atomically on Linux,
  macOS, and Windows (NTFS). On Windows, file modes such as `0600` are not
  enforced; protect `.age/` with folder permissions. CI runs the full test suite,
  including rotation and interruption tests, on Ubuntu, macOS, and Windows.

---

## Git Integration

### `.gitignore` rules

Running `envage init-key` automatically adds these rules to your `.gitignore`:

```gitignore
# --- envage managed ---
# Decrypted env files — never commit
.env*
!.env*.age
!.env.example
!.env.template
# Age private key
.age/key.txt
# --- end envage ---
```

### Staged file warning

If you accidentally `git add` a decrypted env file before encrypting, the
`encrypt` command will catch it and exit with:

```
✖ You are trying to commit a decrypted env file.
✖ Only encrypted .age files are allowed.
  apps/web/.env.prod
```

### Optional: pre-commit hook

Add this to `.git/hooks/pre-commit` to prevent accidental commits entirely:

```bash
#!/usr/bin/env bash
npx envage status 2>/dev/null | grep -q "decrypted" && \
  echo "❌ You have decrypted env files. Run: npx envage encrypt --all" && \
  exit 1
exit 0
```

---

## Monorepo Structure

```
monorepo/
├── .age/
│   ├── key.txt              ← private key (gitignored)
│   └── key.pub              ← public key  (commit this)
├── apps/
│   ├── web/
│   │   ├── .env.dev         ← decrypted (gitignored)
│   │   ├── .env.dev.age     ← encrypted (committed ✅)
│   │   ├── .env.prod        ← decrypted (gitignored)
│   │   └── .env.prod.age    ← encrypted (committed ✅)
│   ├── admin/
│   │   ├── .env.dev.age
│   │   └── .env.prod.age
│   └── portal/              ← app using root env (plain .env)
│       ├── .env             ← decrypted (gitignored)
│       ├── .env.age         ← encrypted (committed ✅)
│       └── .env.staging.age ← encrypted (committed ✅)
├── packages/
│   └── api/
│       ├── .env.dev.age
│       └── .env.prod.age
├── envage.config.json       ← created by init-key, committed ✅
└── .gitignore               ← auto-updated by envage
```

---

## Security Notes

- **Never commit or share `.age/key.txt`** — it is your private identity.
  Give each teammate their own identity and add only their public recipient.
- **Decrypted values are never logged** — not in verbose mode, not in errors
- **Production decryption is gated** — always requires explicit `y` confirmation
- **Encrypted files are binary** — they cannot be accidentally read as text
- The `age` format provides authenticated encryption; tampering is detectable

---

## Development

```bash
# Install dependencies
pnpm install

# Build
pnpm build

# Run tests
pnpm test

# Type-check only
pnpm lint
```

---

## License

MIT © [Ali Safarim](https://github.com/AliSafari-IT/envage)
