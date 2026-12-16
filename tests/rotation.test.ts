import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import fs from "fs/promises";
import path from "path";
import os from "os";
import * as age from "age-encryption";
import { generateKeyPairToFolder, generateKeyPair } from "../src/lib/keygen.js";
import { encryptEnv } from "../src/lib/encrypt.js";
import { saveConfig } from "../src/lib/config.js";
import { updateRecipient } from "../src/lib/recipients.js";
import { rotateKey, verifyKey, loadIdentity } from "../src/lib/rotation.js";
import { recoverInterrupted } from "../src/lib/transaction.js";
import { createCLI } from "../src/cli/index.js";

const SECRET = "API_TOKEN=rotation-fixture-value";

describe("key rotation and recovery", () => {
  let cwd: string, keyFile: string, oldIdentity: string;
  const cipher = (rel: string) => path.join(cwd, rel);
  const slots = [".env.dev.age", "apps/web/.env.dev.age", "apps/web/.env.age"];

  async function decrypt(identity: string, rel: string) {
    const d = new age.Decrypter(); d.addIdentity(identity);
    return d.decrypt(await fs.readFile(cipher(rel)), "text");
  }
  async function snapshot() {
    const names = [...slots, "envage.config.json", ".age/key.txt", ".age/key.pub"];
    return Object.fromEntries(await Promise.all(names.map(async n => [n, await fs.readFile(cipher(n))])));
  }

  beforeEach(async () => {
    cwd = await fs.mkdtemp(path.join(os.tmpdir(), "envage-rotate-"));
    ({ keyFile } = await generateKeyPairToFolder(".age", cwd));
    oldIdentity = (await loadIdentity(keyFile)).identity;
    await saveConfig({ apps: [".", "apps/*"], envs: ["root", "dev", "prod"], keyFile: ".age/key.txt", keyPubFile: ".age/key.pub" }, cwd);
    await fs.mkdir(cipher("apps/web"), { recursive: true });
    for (const rel of [".env.dev", "apps/web/.env.dev", "apps/web/.env"]) {
      await fs.writeFile(cipher(rel), SECRET);
      const folder = path.dirname(cipher(rel));
      await encryptEnv({ folder, env: rel.endsWith(".dev") ? "dev" : "root", keyFile });
      await fs.rm(cipher(rel));
    }
  });
  afterEach(async () => { jest.restoreAllMocks(); await fs.rm(cwd, { recursive: true, force: true }); });

  it("verifies an identity against every configured ciphertext without writing", async () => {
    const before = await snapshot();
    const result = await verifyKey({ cwd });
    expect(result.ok.sort()).toEqual([...slots].sort());
    expect(result.failed).toEqual([]);
    expect(result.authorized).toBeNull();
    expect(result.missing).toContain("apps/web/.env.prod.age");
    const stranger = await generateKeyPairToFolder("other", cwd);
    const foreign = await verifyKey({ cwd, keyFile: stranger.keyFile });
    expect(foreign.failed.sort()).toEqual([...slots].sort());
    expect(await snapshot()).toEqual(before);
  });

  it("dry-run reports intended changes without modifying files or exposing secrets", async () => {
    const before = await snapshot();
    const entries = (await fs.readdir(cwd)).sort();
    const result = await rotateKey({ cwd, dryRun: true });
    expect(result.dryRun).toBe(true);
    expect(result.files.sort()).toEqual([...slots].sort());
    expect(result.newRecipient).toBeUndefined();
    expect(result.keyFilesReplaced).toEqual([".age/key.txt", ".age/key.pub"]);
    expect(await snapshot()).toEqual(before);
    expect((await fs.readdir(cwd)).sort()).toEqual(entries);
    await expect(fs.access(cipher(".age/retired"))).rejects.toThrow();
    const text = JSON.stringify(result);
    expect(text).not.toContain("rotation-fixture-value");
    expect(text).not.toContain("AGE-SECRET-KEY");
  });

  it("CLI dry-run output contains no secret values or private keys", async () => {
    const lines: string[] = [];
    for (const method of ["log", "warn", "error"] as const) {
      jest.spyOn(console, method).mockImplementation((...args: unknown[]) => { lines.push(args.join(" ")); });
    }
    const previous = process.cwd();
    try {
      process.chdir(cwd);
      await createCLI().parseAsync(["key", "rotate", "--all", "--dry-run"], { from: "user" });
    } finally { process.chdir(previous); }
    const output = lines.join("\n");
    expect(output).toMatch(/Dry run/);
    expect(output).toMatch(/would re-encrypt/);
    expect(output).not.toContain("rotation-fixture-value");
    expect(output).not.toContain("AGE-SECRET-KEY");
  });

  it("rotated files decrypt with the new key only, and the old key is archived", async () => {
    const result = await rotateKey({ cwd });
    const fresh = await loadIdentity(keyFile);
    expect(fresh.identity).not.toBe(oldIdentity);
    expect(result.newRecipient).toBe(fresh.recipient);
    expect((await fs.readFile(cipher(".age/key.pub"), "utf8")).trim()).toBe(fresh.recipient);
    for (const rel of slots) {
      expect(await decrypt(fresh.identity, rel)).toBe(SECRET);
      await expect(decrypt(oldIdentity, rel)).rejects.toThrow();
    }
    const archived = await loadIdentity(cipher(result.archivedKey!));
    expect(archived.identity).toBe(oldIdentity);
    expect(await fs.readFile(cipher(".age/retired/.gitignore"), "utf8")).toBe("*\n");
    if (process.platform !== "win32") {
      expect((await fs.stat(cipher(result.archivedKey!))).mode & 0o777).toBe(0o600);
      expect((await fs.stat(keyFile)).mode & 0o777).toBe(0o600);
    }
    expect((await verifyKey({ cwd })).failed).toEqual([]);
    expect((await fs.readdir(cwd)).filter(f => f.startsWith(".envage-recovery-") || f.endsWith(".lock"))).toEqual([]);
    // Plaintext never touches disk during rotation.
    await expect(fs.access(cipher(".env.dev"))).rejects.toThrow();
  });

  it("replaces only the rotated recipient and keeps teammates authorized", async () => {
    const teammate = await generateKeyPair();
    await updateRecipient("add", teammate.recipient, { cwd });
    const replacement = await generateKeyPairToFolder("incoming", cwd);
    const incoming = await loadIdentity(replacement.keyFile);
    const result = await rotateKey({ cwd, newKeyFile: replacement.keyFile });
    const config = JSON.parse(await fs.readFile(cipher("envage.config.json"), "utf8"));
    expect(config.recipients).toEqual([incoming.recipient, teammate.recipient]);
    expect(result.recipientsBefore).toHaveLength(2);
    for (const rel of slots) {
      expect(await decrypt(incoming.identity, rel)).toBe(SECRET);
      expect(await decrypt(teammate.identity, rel)).toBe(SECRET);
      await expect(decrypt(oldIdentity, rel)).rejects.toThrow();
    }
    expect((await verifyKey({ cwd })).authorized).toBe(true);
    // The old identity is no longer authorized in config.
    const archived = cipher(result.archivedKey!);
    expect((await verifyKey({ cwd, keyFile: archived })).authorized).toBe(false);
  });

  it("keeps legacy single-key configs working without adding recipients", async () => {
    await rotateKey({ cwd });
    const config = JSON.parse(await fs.readFile(cipher("envage.config.json"), "utf8"));
    expect(config.recipients).toBeUndefined();
    await fs.writeFile(cipher(".env.dev"), "NEW=1");
    await encryptEnv({ folder: cwd, env: "dev", keyFile });
    expect(await decrypt((await loadIdentity(keyFile)).identity, ".env.dev.age")).toBe("NEW=1");
  });

  it.each([
    ["invalid identity", async () => { await fs.writeFile(keyFile, "# no key here\nnot-an-identity\n"); }, /Invalid age identity/],
    ["undecryptable file", async () => { await fs.writeFile(cipher("apps/web/.env.age"), "corrupt"); }, /Cannot decrypt apps\/web\/\.env\.age/],
    ["passphrase-encrypted file", async () => {
      await fs.writeFile(cipher("apps/web/.env"), SECRET);
      await encryptEnv({ folder: cipher("apps/web"), env: "root", passphrase: "pw" });
      await fs.rm(cipher("apps/web/.env"));
    }, /Cannot decrypt/],
  ])("fails without data loss on %s", async (_name, breakIt, message) => {
    await breakIt();
    const before = await snapshot();
    await expect(rotateKey({ cwd })).rejects.toThrow(message);
    await expect(rotateKey({ cwd, dryRun: true })).rejects.toThrow(message);
    expect(await snapshot()).toEqual(before);
    await expect(fs.access(cipher(".age/retired"))).rejects.toThrow();
  });

  it("never echoes a malformed identity in errors", async () => {
    await fs.writeFile(keyFile, "AGE-SECRET-KEY-1LEAKME\n");
    await expect(rotateKey({ cwd })).rejects.toThrow(/^Invalid age identity in [^\n]*key\.txt\.$/);
    await expect(verifyKey({ cwd })).rejects.not.toThrow(/LEAKME/);
  });

  it("rejects rotating to the same, unconfigured, or already-authorized identity", async () => {
    await expect(rotateKey({ cwd, newKeyFile: keyFile })).rejects.toThrow(/current identity/);
    const teammate = await generateKeyPairToFolder("team", cwd);
    await updateRecipient("add", (await loadIdentity(teammate.keyFile)).recipient, { cwd });
    await expect(rotateKey({ cwd, newKeyFile: teammate.keyFile })).rejects.toThrow(/already a configured recipient/);
    const outsider = await generateKeyPairToFolder("outsider", cwd);
    await expect(rotateKey({ cwd, keyFile: outsider.keyFile })).rejects.toThrow(/not a configured recipient/);
  });

  it.each([1, 2, 4, 6])("rolls back keys, ciphertext and config when write %i fails", async (failure) => {
    await updateRecipient("add", (await generateKeyPair()).recipient, { cwd });
    const before = await snapshot();
    const rename = fs.rename.bind(fs); let calls = 0;
    jest.spyOn(fs, "rename").mockImplementation(async (a, b) => {
      if (!String(b).includes(".envage-recovery-") && ++calls === failure) throw new Error("injected rename failure");
      return rename(a, b);
    });
    await expect(rotateKey({ cwd })).rejects.toThrow(/injected/);
    jest.restoreAllMocks();
    expect(await snapshot()).toEqual(before);
    for (const rel of slots) expect(await decrypt(oldIdentity, rel)).toBe(SECRET);
    expect((await fs.readdir(cwd)).filter(f => /\.tmp$|\.lock$|^\.envage-recovery-/.test(f))).toEqual([]);
  });

  it("recovers every original after an interrupted rotation with failed rollback", async () => {
    const before = await snapshot();
    const rename = fs.rename.bind(fs); let writes = 0;
    jest.spyOn(fs, "rename").mockImplementation(async (a, b) => {
      // Simulate a crash: the third write fails and the disk stays unwritable during rollback.
      if (!String(b).includes(".envage-recovery-") && ++writes >= 3) throw new Error("disk failure");
      return rename(a, b);
    });
    await expect(rotateKey({ cwd })).rejects.toThrow(/Rollback failed.*envage key recover/s);
    jest.restoreAllMocks();
    const [recoveryDir] = (await fs.readdir(cwd)).filter(f => f.startsWith(".envage-recovery-"));
    expect(await fs.readFile(cipher(`${recoveryDir}/.gitignore`), "utf8")).toBe("*\n");
    // Leave a stale lock as a killed process would.
    await fs.writeFile(cipher("envage.config.json.lock"), "");
    await expect(rotateKey({ cwd })).rejects.toThrow(/locked/);
    await fs.rm(cipher("envage.config.json.lock"));
    await expect(rotateKey({ cwd })).rejects.toThrow(/Unfinished/);
    await fs.writeFile(cipher("envage.config.json.lock"), "");

    const report = await recoverInterrupted(cwd);
    expect(report.lockRemoved).toBe(true);
    expect(report.restored.length).toBeGreaterThan(0);
    expect(await snapshot()).toEqual(before);
    for (const rel of slots) expect(await decrypt(oldIdentity, rel)).toBe(SECRET);
    expect((await verifyKey({ cwd })).failed).toEqual([]);
    expect(await recoverInterrupted(cwd)).toEqual({ directories: [], restored: [], lockRemoved: false });
    // A clean rotation now succeeds.
    await rotateKey({ cwd });
  });

  it("recover removes a recovery directory interrupted before its manifest was written", async () => {
    const before = await snapshot();
    await fs.mkdir(cipher(".envage-recovery-abc"));
    await fs.writeFile(cipher(".envage-recovery-abc/0.backup"), "partial");
    const report = await recoverInterrupted(cwd);
    expect(report.restored).toEqual([]);
    expect(report.directories).toHaveLength(1);
    expect(await snapshot()).toEqual(before);
  });

  it("CLI requires --all for rotation and exits non-zero when verify fails", async () => {
    const previous = process.cwd(); const exit = process.exitCode;
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(console, "log").mockImplementation(() => {});
    try {
      process.chdir(cwd);
      const before = await snapshot();
      await createCLI().parseAsync(["key", "rotate"], { from: "user" });
      expect(process.exitCode).toBe(1);
      expect(await snapshot()).toEqual(before);
      process.exitCode = 0;
      await fs.writeFile(cipher(".env.dev.age"), "corrupt");
      await createCLI().parseAsync(["key", "verify"], { from: "user" });
      expect(process.exitCode).toBe(1);
    } finally { process.chdir(previous); process.exitCode = exit; }
  });
});
