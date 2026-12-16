/**
 * CLI `key` commands: verify, rotate and recover encryption identities.
 *
 * Usage:
 *   envage key verify [--key <file>]
 *   envage key rotate --all [--key <file>] [--new-key <file>] [--dry-run]
 *   envage key recover
 *
 * SECURITY: only file paths and public recipients are printed, never secrets.
 */
import type { Command } from "commander";
import { rotateKey, verifyKey } from "../../lib/rotation.js";
import { recoverInterrupted } from "../../lib/transaction.js";
import { logger } from "../../lib/logger.js";

/** Abbreviate a public recipient for display. */
const short = (recipient: string) => `${recipient.slice(0, 12)}…${recipient.slice(-6)}`;

export function registerKey(program: Command): void {
  const command = program.command("key").description("Verify, rotate and recover encryption identities");

  command.command("verify")
    .description("check that an identity decrypts every configured ciphertext (read-only)")
    .option("-k, --key <file>", "identity file to check (default: config keyFile)")
    .action(async (opts: { key?: string }) => {
      try {
        const result = await verifyKey({ keyFile: opts.key });
        logger.info(`Identity ${short(result.recipient)}`);
        if (result.authorized === false) logger.error("Not a configured recipient in envage.config.json.");
        else if (result.authorized === null) logger.detail("Legacy single-key mode (no recipients configured).");
        result.ok.forEach(f => logger.success(`decrypts  ${f}`));
        result.failed.forEach(f => logger.error(`cannot decrypt  ${f}`));
        result.missing.forEach(f => logger.skip(`no ciphertext  ${f}`));
        logger.raw(`\n${result.ok.length} ok  ${result.failed.length} failed  ${result.missing.length} missing`);
        if (result.failed.length || result.authorized === false) process.exitCode = 1;
      } catch (err: unknown) {
        logger.error(err instanceof Error ? err.message : String(err));
        process.exitCode = 1;
      }
    });

  command.command("rotate")
    .description("replace an identity and re-encrypt every configured ciphertext")
    .option("--all", "re-encrypt all configured apps and environments (required)")
    .option("-k, --key <file>", "current identity to rotate out (default: config keyFile)")
    .option("--new-key <file>", "replacement identity (default: generate a new one)")
    .option("--dry-run", "report the intended changes without modifying any file")
    .action(async (opts: { all?: boolean; key?: string; newKey?: string; dryRun?: boolean }) => {
      if (!opts.all) {
        logger.error("Key rotation re-encrypts every configured file; pass --all to confirm.");
        process.exitCode = 1;
        return;
      }
      try {
        const r = await rotateKey({ keyFile: opts.key, newKeyFile: opts.newKey, dryRun: opts.dryRun });
        if (r.dryRun) logger.header("Dry run — no files were changed");
        logger.info(`Outgoing identity  ${short(r.oldRecipient)}`);
        logger.info(`Incoming identity  ${r.newRecipient ? short(r.newRecipient) : "new identity (generated on rotation)"}`);
        const verb = r.dryRun ? "would re-encrypt" : "re-encrypted";
        r.files.forEach(f => logger.success(`${verb}  ${f}`));
        r.missing.forEach(f => logger.skip(`no ciphertext  ${f}`));
        r.keyFilesReplaced.forEach(f => logger.detail(`${r.dryRun ? "would replace" : "replaced"} key file  ${f}`));
        if (r.recipientsAfter) logger.detail(`${r.dryRun ? "would update" : "updated"} recipients in envage.config.json (${r.recipientsAfter.length} total)`);
        if (r.dryRun) return;
        logger.success(`Rotated ${r.files.length} file(s).`);
        logger.warn(`Outgoing identity archived to ${r.archivedKey} (Git-ignored).`);
        logger.warn("Keep it only while you need old Git history; destroy it now if it was compromised.");
        logger.warn("Teammates must update to the new public key. Rotate underlying API credentials separately.");
      } catch (err: unknown) {
        logger.error(err instanceof Error ? err.message : String(err));
        process.exitCode = 1;
      }
    });

  command.command("recover")
    .description("restore originals after an interrupted key rotation or recipient update")
    .action(async () => {
      try {
        const r = await recoverInterrupted();
        if (!r.directories.length && !r.lockRemoved) { logger.success("Nothing to recover."); return; }
        r.restored.forEach(f => logger.success(`restored  ${f}`));
        if (r.lockRemoved) logger.detail("removed stale envage.config.json.lock");
        logger.success(`Recovered ${r.directories.length} interrupted update(s). Run "envage key verify" to confirm.`);
      } catch (err: unknown) {
        logger.error(err instanceof Error ? err.message : String(err));
        process.exitCode = 1;
      }
    });
}
