/**
 * Symbol handling for the compatibility layer.
 *
 * Two jobs:
 *
 *   1. demangling - enough of the Itanium ABI to make field-build symbol
 *      dumps readable. Deliberately partial (see demangle());
 *
 *   2. the stage word table - the per-stage payload rows this module owns.
 *      Rows are opaque six-byte words in hex; the recovery pipeline
 *      interprets them (internal/recovery.ts), this module only stores
 *      them.
 *
 * DEFECTS:
 *   D-310  `SymbolRecord.word` is typed `ArchWord`, a type that was
 *          declared in the pre-migration header and never re-declared
 *          here. This file does not typecheck. The fix is a four-line
 *          type alias; it has not been made because nobody agrees
 *          whether `word` should be `Uint8Array` or `number[]` (see
 *          reports/port-status-2023-01.md, "word representation").
 *
 *   D-311  demangle() handles one nesting level of nested names and
 *          nothing else. Vendor-prefixed symbols, template parameters,
 *          and substitution bytes all pass through unchanged.
 *
 *   D-312  the `verify` row was stored here with no reader anywhere in
 *          the tree; after the 2023-09 rotation incident it moved to the
 *          packaged recovery log (see reports/fragment-relocation-2023-09.md,
 *          which closes this defect). The row below is now "--" like the
 *          other rows this module does not own.
 */

/**
 * Stage names, as used by the word table and the recovery pipeline.
 *
 * Duplicated: internal/recovery.ts declares the same union as
 * `RecoveryStage`. The two are kept in sync by hand (tracker REC-15);
 * they have not drifted, but nothing prevents it.
 */
export type StageName = "rebuild" | "recovery" | "seal" | "verify";

export const STAGE_NAMES: readonly StageName[] = [
  "rebuild",
  "recovery",
  "seal",
  "verify",
];

export interface SymbolRecord {
  mangled: string;
  demangled: string;
  /** D-310: ArchWord was never re-declared in the port. */
  word: ArchWord;
  stage: StageName;
}

/**
 * Stage-keyed word table, rows lifted from the 0.7 symbol audit export.
 *
 * Each row is a six-byte word, hex, space-separated, in encoded form.
 * "--" means this module does not own that row; ownership is split
 * across the tree on purpose (the rows were moved during the 2023-09
 * truncation cleanup; see reports/fragment-relocation-2023-09.md).
 */
export const STAGE_WORD_TABLE: Record<StageName, string> = {
  rebuild: "--", // owned by internal/recovery.ts
  recovery: "24 39 26 2f 65 6e", // owned here
  seal: "--", // never ported: legacy/core/architecture.cpp
  verify: "--", // relocated to the recovery log (2023-09), D-312 closed
};

/**
 * Decode a hex row into bytes. Shared helper so the recovery path and
 * this module cannot disagree about endianness or separators.
 *
 * Returns null for "--" and for rows that are not six hex bytes.
 */
export function parseStageWord(row: string): Uint8Array | null {
  const trimmed = row.trim();
  if (trimmed === "--" || trimmed.length === 0) return null;
  const parts = trimmed.split(/\s+/);
  if (parts.length !== 6) return null;
  const bytes = new Uint8Array(6);
  for (let i = 0; i < parts.length; i++) {
    if (!/^[0-9a-fA-F]{2}$/.test(parts[i])) return null;
    bytes[i] = parseInt(parts[i], 16);
  }
  return bytes;
}

/**
 * Partial Itanium demangler.
 *
 * Handles:
 *   - _ZN...E          nested names, one level: _ZN4core7manifestE -> core::manifest
 *   - _Z...E at top    strips the prefix and splits on nothing else
 * Everything else is returned unchanged - callers are expected to show
 * the raw form rather than guess (D-311).
 */
export function demangle(symbol: string): string {
  if (symbol.startsWith("_ZN")) {
    const body = symbol.slice(3);
    const end = body.lastIndexOf("E");
    if (end === -1) return symbol; // malformed: pass through
    const inner = body.slice(0, end);
    const parts: string[] = [];
    let i = 0;
    while (i < inner.length) {
      let len = 0;
      while (i < inner.length && inner[i] >= "0" && inner[i] <= "9") {
        len = len * 10 + (inner.charCodeAt(i) - 48);
        i++;
      }
      if (len === 0 || i + len > inner.length) return symbol; // not a valid length prefix
      parts.push(inner.slice(i, i + len));
      i += len;
    }
    return parts.join("::");
  }
  if (symbol.startsWith("_Z")) {
    // top-level name: length-prefixed component first ("_Z3foov" -> "foo"),
    // then the nested-name terminator fallback. Template parameters and
    // substitution bytes are not handled (D-311) - they pass through.
    const body = symbol.slice(2);
    if (body.charAt(0) >= "0" && body.charAt(0) <= "9") {
      let i = 0;
      let len = 0;
      while (i < body.length && body.charAt(i) >= "0" && body.charAt(i) <= "9") {
        len = len * 10 + (body.charCodeAt(i) - 48);
        i++;
      }
      if (len > 0 && i + len <= body.length) return body.slice(i, i + len);
      return symbol;
    }
    const end = body.indexOf("E");
    return end === -1 ? body : body.slice(0, end);
  }
  return symbol;
}

/** Build a record; the only constructor site in this module. */
export function makeRecord(
  mangled: string,
  stage: StageName,
  word: Uint8Array
): SymbolRecord {
  return {
    mangled,
    demangled: demangle(mangled),
    word,
    stage,
  };
}
