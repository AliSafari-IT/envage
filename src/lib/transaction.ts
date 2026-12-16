import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

export const RECOVERY_PREFIX = ".envage-recovery-";

/** Replace one file using a private, same-directory temporary file. */
export async function atomicWrite(file: string, data: Uint8Array | string): Promise<void> {
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    const handle = await fs.open(temp, "wx", 0o600);
    try { await handle.writeFile(data); await handle.sync(); }
    finally { await handle.close(); }
    await fs.rename(temp, file);
  } finally {
    await fs.rm(temp, { force: true });
  }
}

/** Roll back completed replacements if a later replacement fails. */
export async function replaceFiles(
  changes: { file: string; before: Uint8Array; after: Uint8Array }[],
  recoveryParent = changes.length ? path.dirname(changes[changes.length - 1].file) : ".",
): Promise<void> {
  if (!changes.length) return;
  // Keep durable ciphertext/config backups for process interruption or failed rollback.
  const recovery = await fs.mkdtemp(path.join(recoveryParent, RECOVERY_PREFIX));
  let retainRecovery = false;
  const completed: typeof changes = [];
  try {
    // Backups may include a private key during key rotation: keep them out of Git.
    await atomicWrite(path.join(recovery, ".gitignore"), "*\n");
    for (const [index, change] of changes.entries()) {
      await atomicWrite(path.join(recovery, `${index}.backup`), change.before);
    }
    await atomicWrite(path.join(recovery, "manifest.json"), JSON.stringify(changes.map((c, i) => ({file: c.file, backup: `${i}.backup`})), null, 2));
    for (const change of changes) {
      // Reject concurrent edits before overwriting them.
      if (!Buffer.from(await fs.readFile(change.file)).equals(Buffer.from(change.before))) {
        throw new Error("File changed during update; retry with no concurrent writers.");
      }
      await atomicWrite(change.file, change.after);
      completed.push(change);
    }
  } catch (error) {
    const failures: string[] = [];
    for (const change of completed.reverse()) {
      try { await atomicWrite(change.file, change.before); }
      catch { failures.push(change.file); }
    }
    if (failures.length) {
      retainRecovery = true;
      throw new Error(`Rollback failed for: ${failures.join(", ")}. Run "envage key recover" or restore originals from ${recovery}/manifest.json before continuing.`);
    }
    throw error;
  } finally {
    if (!retainRecovery) await fs.rm(recovery, { recursive: true, force: true });
  }
}

/** Recovery directories left in `cwd` by an interrupted or failed update. */
export async function findRecoveryDirs(cwd: string): Promise<string[]> {
  return (await fs.readdir(cwd)).filter(name => name.startsWith(RECOVERY_PREFIX)).map(name => path.join(cwd, name));
}

/** Refuse to start an update while an earlier one is unfinished. */
export async function assertNoRecovery(cwd: string): Promise<void> {
  if ((await findRecoveryDirs(cwd)).length) {
    throw new Error('Unfinished update: run "envage key recover" (or restore originals from the recovery manifest) before continuing.');
  }
}

/** Run `fn` holding the exclusive `envage.config.json.lock` in `cwd`. */
export async function withUpdateLock<T>(configPath: string, fn: () => Promise<T>): Promise<T> {
  const lockPath = `${configPath}.lock`;
  const lock = await fs.open(lockPath, "wx", 0o600).catch(() => {
    throw new Error(`Update locked; ensure no update is running before removing ${path.basename(lockPath)}.`);
  });
  try { return await fn(); }
  finally {
    await lock.close();
    await fs.rm(lockPath, { force: true });
  }
}

export interface RecoveryReport {
  /** Recovery directories processed. */
  directories: string[];
  /** Files restored from backups. */
  restored: string[];
  /** Whether a stale update lock was removed. */
  lockRemoved: boolean;
}

/**
 * Restore every original listed in leftover recovery manifests, then remove the
 * recovery directories and the stale update lock. Run only when no other envage
 * process is writing. A directory without a manifest was interrupted before any
 * original changed, so it is removed without restoring anything.
 */
export async function recoverInterrupted(cwd = process.cwd(), configFile = "envage.config.json"): Promise<RecoveryReport> {
  const directories = await findRecoveryDirs(cwd);
  const restored: string[] = [];
  for (const dir of directories) {
    let manifest: { file: string; backup: string }[] | undefined;
    try { manifest = JSON.parse(await fs.readFile(path.join(dir, "manifest.json"), "utf8")); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new Error(`Cannot read ${dir}/manifest.json; restore originals manually.`);
    }
    if (manifest) {
      if (!Array.isArray(manifest) || manifest.some(e => typeof e?.file !== "string" || typeof e?.backup !== "string" || path.basename(e.backup) !== e.backup)) {
        throw new Error(`Invalid ${dir}/manifest.json; restore originals manually.`);
      }
      // Read every backup first so a missing one fails before any file changes.
      const backups = await Promise.all(manifest.map(e => fs.readFile(path.join(dir, e.backup))));
      for (const [i, entry] of manifest.entries()) {
        await atomicWrite(entry.file, backups[i]);
        restored.push(entry.file);
      }
    }
    await fs.rm(dir, { recursive: true, force: true });
  }
  const lockPath = path.join(cwd, `${configFile}.lock`);
  let lockRemoved = false;
  try { await fs.access(lockPath); await fs.rm(lockPath, { force: true }); lockRemoved = true; }
  catch { /* no lock */ }
  return { directories, restored, lockRemoved };
}
