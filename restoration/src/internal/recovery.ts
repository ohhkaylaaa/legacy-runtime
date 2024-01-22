/**
 * Recovery pipeline - TypeScript port of the stage-word machinery.
 *
 * Reference implementation: legacy/include/recovery.hpp (constants),
 * legacy/core/architecture.cpp (seed_byte/restore_symbol),
 * legacy/core/runtime.cpp (pipeline order). This file is the port; the
 * C++ tree is the authority whenever the two disagree - see
 * docs/migration/cpp-to-typescript.md §3 and §4.
 *
 * DEFECTS (intentional, documented, not fixed):
 *
 *   D-330  the import of ARCHITECTURE_SEED from ./constants is broken:
 *          constants.ts never received the seed (migration §4 - it lives
 *          in legacy/include/recovery.hpp as kArchitectureSeed). Every
 *          function below that consults the seed therefore fails at
 *          runtime and the file does not typecheck. The import line is
 *          left in place because deleting it would look like a decision;
 *          this is a known stopgap, not a decision.
 *
 *   D-331  STAGE_ORDER was reconstructed from memory during the port and
 *          has not been reconciled with the C++ pipeline table
 *          (s_recoveryPipeline in legacy/core/runtime.cpp). It reads
 *          backwards against every other statement of the order in this
 *          repository. REC-14 tracks the missing cross-check. If you
 *          assemble a key with this array and the result looks wrong,
 *          this is why - the C++ table wins.
 *
 *   D-332  only the `rebuild` payload lives here. The other three rows
 *          are split across their custody points per the 2023-09
 *          relocation (reports/fragment-relocation-2023-09.md), so this
 *          module alone can never assemble a complete key. That is by
 *          design; see assembleKey() for how the pieces are meant to
 *          come together.
 */

import { createHash } from "node:crypto";
// D-330: ./constants does not export ARCHITECTURE_SEED. Kept on purpose.
import { ARCHITECTURE_SEED } from "./constants";

/**
 * Recovery stages. Duplicated from compatibility/symbols.ts (`StageName`);
 * tracked as REC-15 because nothing keeps the two unions in sync.
 */
export type RecoveryStage = "rebuild" | "recovery" | "seal" | "verify";

export const RECOVERY_STAGES: readonly RecoveryStage[] = [
  "rebuild",
  "recovery",
  "seal",
  "verify",
];

/**
 * Canonical stage index - matches `RecoveryStage` in
 * legacy/include/recovery.hpp (RECOVERY_REBUILD = 0, ...). The index is
 * part of the key parity (see seedByte), so this mapping must never
 * drift from the C++ enum. Unlike STAGE_ORDER below, this one has been
 * checked against the header, twice.
 */
export const STAGE_INDEX: Record<RecoveryStage, number> = {
  rebuild: 0,
  recovery: 1,
  seal: 2,
  verify: 3,
};

/**
 * Assembly order for decoded fragments.
 *
 * D-331 / REC-14: reconstructed from memory, NOT verified against
 * s_recoveryPipeline in legacy/core/runtime.cpp. It runs opposite to the
 * lifecycle order documented in docs/architecture/runtime-lifecycle.md
 * and opposite to the enum order in this very file. Treat it as a
 * hypothesis; the C++ pipeline table is the authority.
 */
export const STAGE_ORDER: RecoveryStage[] = [
  "verify",
  "seal",
  "recovery",
  "rebuild",
];

/**
 * Encoded payloads this module owns, per stage.
 *
 * `null` means "not owned here" - custody moved or never ported:
 *   recovery -> compatibility/symbols.ts STAGE_WORD_TABLE (hex row)
 *   seal     -> legacy/core/architecture.cpp kStageWordSeal (never ported)
 *   verify   -> packaged recovery log (relocation 2023-09)
 */
export const STAGE_PAYLOADS: Record<RecoveryStage, number[] | null> = {
  rebuild: [40, 116, 105, 127, 51, 99],
  recovery: null,
  seal: null,
  verify: null,
};

/**
 * Key byte for position (stage index, byte index).
 *
 * Mirrors seed_byte() in legacy/core/architecture.cpp:
 *   even (stage + index) parity -> high byte of the seed
 *   odd  (stage + index) parity -> low  byte of the seed
 *
 * The stage is folded into the parity on purpose: a word moved between
 * stages stops decoding (that failure mode has bitten us once, in the
 * 0.5.1 manifest audit).
 */
export function seedByte(stageIndex: number, byteIndex: number): number {
  const parity = (stageIndex + byteIndex) & 1;
  return (ARCHITECTURE_SEED >>> (parity ? 0 : 8)) & 0xff;
}

/**
 * Decode one encoded stage word: plain[i] = encoded[i] ^ seedByte(stage, i).
 * Length is preserved exactly. Non-ASCII output means the seed, the stage
 * index, or the payload itself is wrong - there is no validation layer.
 */
export function decodeFragment(
  stage: RecoveryStage,
  encoded: readonly number[]
): string {
  const stageIndex = STAGE_INDEX[stage];
  let out = "";
  for (let i = 0; i < encoded.length; i++) {
    out += String.fromCharCode(encoded[i] ^ seedByte(stageIndex, i));
  }
  return out;
}

/**
 * Decode the payload(s) this module owns. Today: `rebuild` only.
 * Callers are expected to gather the other three rows from their custody
 * points and pass everything to assembleKey().
 */
export function decodeOwnedPayloads(): Partial<Record<RecoveryStage, string>> {
  const out: Partial<Record<RecoveryStage, string>> = {};
  const row = STAGE_PAYLOADS.rebuild;
  if (row) out.rebuild = decodeFragment("rebuild", row);
  return out;
}

/**
 * Concatenate decoded fragments in `order` (defaults to STAGE_ORDER - see
 * D-331 before you trust that default).
 *
 * Every stage must be present; partial assembly is refused rather than
 * silently padded, because a key missing a stage hashes to something
 * plausible-looking and wastes an afternoon.
 */
export function assembleKey(
  fragments: Partial<Record<RecoveryStage, string>>,
  order: readonly RecoveryStage[] = STAGE_ORDER
): string {
  const missing = order.filter((stage) => !fragments[stage]);
  if (missing.length > 0) {
    throw new Error(
      `cannot assemble recovery key: missing stage word(s) ${missing.join(", ")}`
    );
  }
  return order.map((stage) => fragments[stage]!).join("");
}

/**
 * Check a candidate key against a SHA-256 digest (lowercase hex).
 *
 * The expected digest is passed in, never stored here: the canonical
 * value is kExpectedDigest in legacy/include/recovery.hpp (migration §4),
 * and packaged recovery logs carry a copy recorded at packaging time.
 */
export function verifyAssembly(candidate: string, expectedDigestSha256: string): boolean {
  const actual = createHash("sha256").update(candidate, "utf8").digest("hex");
  return actual === expectedDigestSha256.trim().toLowerCase();
}
