# Compatibility matrix

What supports what, as of 0.9.0-rc.1. "Reference" = the C++ tree and the
field builds; "port" = `restoration/`. Where the two columns disagree
with each other, [known-issues.md](../known-issues.md) has the entry.

## Targets

| target | reference | port | notes |
|--------|-----------|------|-------|
| x86_64.linux | yes | yes | primary development target for both |
| x86_64.windows | yes | yes | |
| i686.linux | yes | yes | no field build since 0.4.1 |
| armv6.linux | yes | **wrong row** | KI-3: port says wordSize 8, reference says 4 |
| armv7.linux | yes | yes | |
| aarch64.linux | yes | yes | |
| mips32.be | yes | yes | only big-endian target; endian marker 2 |

No target is missing from the port's table. No target has ever been
added to either table without a code change - profiles are compile-time
on the reference side and a frozen record on the port side.

## Manifest schemas

| schema | reference loader (field builds) | port |
|--------|--------------------------------|------|
| `legacy-runtime.manifest/v1` (JSON, 2018) | yes (0.1-0.3) | **rejected** by the compatibility gate |
| `legacy-runtime.manifest/v2` (.lrm text, 2019+) | yes (0.4+) | yes (parser is a strict superset) |
| v2 with `rule` blocks | yes (0.5+) | parsed, **not evaluated** (no evaluator wired; warning emitted) |

The port rejecting v1 is intentional: v1 has no `provides`/`requires`
sets and would register into the registry with semantics the reference
never had. The gate message says "rejected", not "unsupported", which
reads as a decision - it is one.

## Compat hooks (0.5.x loader)

| hook | reference | port |
|------|-----------|------|
| `legacy.moduleId` | yes | records intent only (D-304 upstream) |
| `legacy.endianFlag` | yes | no-op, by design (delegated to architecture layer) |
| `legacy.entryRewrite` | yes | **throws** (D-303) |
| `legacy.versionCoerce` | yes | **throws** (D-303) |
| `legacy.flagPreserve` | no-op | **throws** (D-303) - a no-op in every build we have |

Two of five implemented. The reference's three unimplemented hooks exist
only in field binaries; the port reconstructs their *names* from strings
dumps and their *behavior* not at all.

## Id migrations

| migration | reference | port |
|-----------|-----------|------|
| bare → prefixed (`manifest` → `core.manifest`) | yes (`kIdMigrations`) | **no** (D-304; gate rejects bare ids instead) |
| numeric → namespaced (`0x0101` → `lr::core::manifest`) | yes (`kLegacyKeys`) | **no** (§6.2; `resolveNamespace()` returns null) |

A 0.2.x manifest therefore loads on reference builds and fails - loudly,
at the gate - on the port. That is the intended direction of travel
(reject loudly rather than load wrong), but it means the port cannot
load *any* pre-0.4 manifest, even the ones with prefixed ids that the
bare-id migration would not have touched.

## Diagnostics shape

| | reference | port |
|--|-----------|------|
| format | flat strings | `{file, line, col, message, severity}` |
| adapter | — | none; promises of one were removed from the migration doc rather than implemented |

Grep compatibility: stage-name prefixes (`link:`, `recovery:`,
`validate:`) are identical on both sides. That is the contract people
actually rely on.

## Recovery verification

| | reference | port |
|--|-----------|------|
| seed available | yes (`recovery.hpp`) | **no** (D-330) |
| digest available | yes (`kExpectedDigest`) | passed in as an argument; no stored copy |
| assembly order | pipeline table (verified) | `STAGE_ORDER` (unverified, D-331) |
| missing words | non-fatal | `assembleKey()` throws (policy question open, see recovery-status report) |
| digest mismatch | fatal | `verifyAssembly()` returns false; caller decides |

The last row is the one real behavioral divergence nobody has ruled on:
the reference makes mismatch fatal inside `run_recovery()`; the port
returns a boolean and leaves policy to the caller. Until migration §7
answers it, port callers that ignore the return value are wrong in a way
the reference could not be.

---

**See also:** [contents](../README.md) · [C++ → TypeScript](cpp-to-typescript.md) · [Known issues](../known-issues.md) · [Release history](../release-history.md)
