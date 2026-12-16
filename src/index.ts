/**
 * @asafarim/envage — Public programmatic API
 *
 * @example
 * ```ts
 * import { encryptEnv, decryptEnv, generateKeyPair, getEnvStatus } from "@asafarim/envage";
 * ```
 */

export { encryptEnv } from "./lib/encrypt.js";
export { decryptEnv } from "./lib/decrypt.js";
export {
  generateKeyPair,
  generateKeyPairToFolder,
  readIdentityFromFile,
  readRecipientFromFile,
} from "./lib/keygen.js";
export { getEnvStatus, getFolderStatus, checkEnvStatus } from "./lib/status.js";
export {
  loadConfig,
  saveConfig,
  initConfig,
  STARTER_CONFIG,
  resolveAppPaths,
  resolveApps,
  isGlobPattern,
  CONFIG_FILENAME,
} from "./lib/config.js";
export {
  ensureGitignore,
  checkStagedEnvFiles,
  getGitignoreRules,
} from "./lib/gitignore.js";
export type { EnvStatus, EnvageConfig, EnvOptions } from "./types.js";

export { updateRecipient, validateRecipients } from "./lib/recipients.js";
export { verifyKey, rotateKey, loadIdentity, RETIRED_KEYS_DIR } from "./lib/rotation.js";
export type { KeyVerifyResult, RotateOptions, RotateResult } from "./lib/rotation.js";
export { recoverInterrupted } from "./lib/transaction.js";
export type { RecoveryReport } from "./lib/transaction.js";
