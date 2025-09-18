# Symbols and recovery API

The two halves of "symbol restoration": the demangler/symbol records in
`compatibility/symbols.ts`, and the stage-word recovery pipeline in
`internal/recovery.ts` + the C++ reference. Read
[lifecycle](../architecture/runtime-lifecycle.md) first if you have not;
this page assumes you know what the four stages are.

Status markers as in [runtime-api.md](runtime-api.md).

## C++ reference (authoritative)

Declared in `legacy/include/recovery.hpp`, implemented in
`legacy/core/architecture.cpp`:

```cpp
std::uint8_t  seed_byte(unsigned stage, std::size_t index);
std::string   restore_symbol(RecoveryStage stage,
                             const std::uint8_t* encoded, std::size_t len);
const std::uint16_t kArchitectureSeed;      // 0x5A17
const char* const    kExpectedDigest;       // sha256 of assembled key
```

`seed_byte` selects between the seed's two bytes by `(stage + index)`
parity: even → high byte, odd → low byte. `restore_symbol` is a pure
XOR loop, length-preserving, never fails. The seed and digest **never
move out of this header** (design rule #2; migration §4 explains what
that costs the port).

## `internal/recovery.ts`

### Key bytes

```ts
function seedByte(stageIndex: number, byteIndex: number): number;
```

Mirrors `seed_byte()`. Given `kArchitectureSeed = 0x5A17`:

| (stage + index) parity | key byte |
|------------------------|----------|
| even                   | `0x5A`   |
| odd                    | `0x17`   |

```ts
seedByte(0, 0);   // 0x5A  (even parity)
seedByte(1, 0);   // 0x17  (odd parity - stage folded in)
seedByte(0, 1);   // 0x17
```

**status: broken (D-330)** — reads `ARCHITECTURE_SEED`, which
`constants.ts` does not export (migration §4). Every return value is
`undefined`-derived garbage until the seed question is answered. The
import is left in place on purpose.

### Decode and assemble

```ts
function decodeFragment(stage: RecoveryStage, encoded: readonly number[]): string;
function decodeOwnedPayloads(): Partial<Record<RecoveryStage, string>>;
function assembleKey(fragments, order = STAGE_ORDER): string;
function verifyAssembly(candidate: string, expectedDigestSha256: string): boolean;
```

- `decodeFragment` — `plain[i] = encoded[i] ^ seedByte(STAGE_INDEX[stage], i)`.
  Stage names index through `STAGE_INDEX`, which **is** verified against
  the C++ enum. Output is unchecked: decoding with the wrong stage,
  seed, or payload yields printable garbage or control characters with no
  error. The 0.5.1 audit found exactly this failure in the wild.
- `decodeOwnedPayloads` — today returns the `rebuild` row only; the
  other three payloads live at their custody points
  (relocation report, `recovery-status-2024-06.md`).
- `assembleKey` — concatenates in `order`, throws if any stage is
  missing. Partial assembly is refused rather than padded.
- `verifyAssembly` — SHA-256, lowercase hex, digest always passed in,
  never stored in this module (migration §4).

**status: broken import (D-330)** for the first two; the rest are
typecheck-clean but unusable while the seed is missing.

### Order constants

```ts
const STAGE_INDEX: Record<RecoveryStage, number>;  // rebuild 0, recovery 1, seal 2, verify 3 - verified
const STAGE_ORDER: RecoveryStage[];                // UNVERIFIED (D-331 / REC-14)
```

`STAGE_ORDER` is the default assembly order for `assembleKey()` and has
not been reconciled against `s_recoveryPipeline` in
`legacy/core/runtime.cpp`. The C++ pipeline table, the `RecoveryStage`
enum, and `runtime-lifecycle.md` all state:
`rebuild → recovery → seal → verify`. **If you are assembling a key,
take the order from those three, not from this array, until REC-14
closes.** The array's own comment says the same thing; it has said it
since January 2024.

## `compatibility/symbols.ts`

```ts
function demangle(symbol: string): string;
function parseStageWord(row: string): Uint8Array | null;
const STAGE_WORD_TABLE: Record<StageName, string>;
interface SymbolRecord { mangled; demangled; word: ArchWord; stage; }  // D-310
```

- `demangle` — Itanium subset: one-or-more-level nested names via
  length prefixes (`_ZN4core8manifestE` → `core::manifest`), top-level
  length-prefixed names (`_Z3foov` → `foo`). Vendor prefixes
  (`_ZSt`, `_ZTV`, `_ZGV`) and templates pass through unchanged
  (D-311, 94.2% coverage on the 0.5.2 export).
- `parseStageWord` — parses a six-byte hex row (`"24 39 26 2f 65 6e"`)
  to bytes; returns `null` for `"--"` and for malformed rows. Shared
  helper so the word table and the recovery path cannot disagree about
  separators.
- `STAGE_WORD_TABLE` — custody pointers (`"--"`) plus exactly one live
  row: `recovery`. Which rows live where is a custody question, not an
  API question; see `reports/fragment-relocation-2023-09.md`.
- `SymbolRecord.word` is typed with a type that does not exist
  (**D-310**; the audit's non-binding recommendation is `number[]`).

**status: partial (D-310, D-311).**

## What the API deliberately does not do

- No `assembleFromEverything()` convenience: four custody points exist
  on purpose (relocation report, "why digests went into the log too").
- No caching of decoded words: decode is cheap and stateless, and a
  cache would be a second place for a wrong stage index to hide.
- No "fix up the seed if it is missing" fallback: a recovery path that
  invents its constants is how field build 0.5.1 shipped a wrong-stage
  word in the first place.

---

**See also:** [contents](../README.md) · [Runtime API](runtime-api.md) · [Runtime lifecycle](../architecture/runtime-lifecycle.md) · [Known issues](../known-issues.md)
