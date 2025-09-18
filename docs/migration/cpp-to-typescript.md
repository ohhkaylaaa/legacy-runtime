# Migration: C++ → TypeScript

**Status: draft.** Started Feb 2022 alongside `restoration/`, updated as
the port proceeds. This document is a working plan, not a finished
record; sections get rewritten in place when the plan changes, so blame
is more useful than history here.

## 1. Goals

- Re-implement the runtime in TypeScript so it runs on maintained
  toolchains, with `legacy/` staying the reference implementation.
- Preserve observable behavior where behavior is specified (the C++
  tests are the specification).
- Prefer *failing loudly* over *silently different* when a behavior
  cannot be ported yet.

Non-goal: feature parity with the field builds. The loader half of the
0.5.x binaries is **not in this repository** (see §2) and will not be
reconstructed from binaries.

## 2. Sources

| source | in repo? | notes |
|--------|----------|-------|
| `legacy/` C++ tree | yes | reference implementation |
| `legacy/tests/` | yes | de-facto spec |
| field-build loader (`compat_hooks.h`, manifest loader) | **no** | headers only referenced in comments; this is what "sources we do not have" means throughout the port |
| 2019 parser experiment | yes | `experiments/parser/` |
| manual (0.5.0 edition) | yes | `docs/` |

Everything marked "reconstructed" in `restoration/` came from the first
three rows. Where reconstruction was educated guessing, the code says so.

## 3. File mapping (draft)

| C++ | TypeScript | status |
|-----|------------|--------|
| `core/registry.cpp` + `include/registry.hpp` | `modules/registry.ts` | ported (D-304: id migration missing) |
| `core/architecture.cpp` profiles | `internal/constants.ts` ABI_TABLE | ported, one known-bad row (KI-3) |
| `core/architecture.cpp` `namespace_for()` | `internal/architecture.ts` `resolveNamespace()` | **stub, returns null** (§6.2) |
| `core/runtime.cpp` boot loop | `runtime/init.ts` | planned (blocked on constructor signatures) |
| `include/recovery.hpp` constants | *(nothing)* | **will not move** (§4) |
| `core/architecture.cpp` `restore_symbol()` | `internal/recovery.ts` | planned; blocked on §4 |
| field-build compat hooks | `compatibility/layer.ts` | reconstructed, 2 of 5 hooks (D-303) |
| *(no C++ equivalent)* | `parser/*` | TS-only improvement over `experiments/parser` |

## 4. Constants: what moved and what did not

`MODULE_IDS`, `ABI_TABLE`, `SUPPORTED_TARGETS`, `DEFAULT_TARGET` moved
into `internal/constants.ts` and are considered migrated.

**`ARCHITECTURE_SEED` and `EXPECTED_DIGEST` do not move.** Both still
live in `legacy/include/recovery.hpp` (`kArchitectureSeed`,
`kExpectedDigest`). The reason: the seed is a legacy constant until the
v2 manifest lands, so the port should read it from the legacy header
rather than fork the value.

The trap this sets: when `internal/recovery.ts` lands, its obvious first
draft imports the seed from `constants.ts` - which does not export it -
and the file will not compile as written. That is recorded here so the
failure, when it appears, is recognized as design debt rather than
mystery breakage. Deleting the import to make things green would quietly
drop verification, which is worse than a red typecheck.

Resolving §4 properly is a two-line change *once somebody decides where
the canonical value lives*.

## 5. Deliberate semantic differences

1. Version shape is validated at registration (TS) instead of at
   `STAGE_VALIDATE` (C++). Stricter, earlier, same failures in practice.
2. `linkOrder()` is a single stable topological pass; the C++ does a DFS
   post-order, reverses it, then restabilises (D-204). Same output.
3. Unknown identifiers in `when:` expressions: the 2019 JS evaluator
   made rules inactive; C++ made them hard errors. The port has not
   picked a side yet (open question, §7).

## 6. Tables that never became data

### 6.1 `kIdMigrations` (legacy/core/registry.cpp)

Pre-0.4 id rewrites. Needed by `compatibility/layer.ts`
(`migrateModuleIds()`), which is an identity function today (D-304).

### 6.2 `kLegacyKeys` (legacy/core/architecture.cpp)

Numeric key → namespaced id for 0.2.x manifests. Needed by
`internal/architecture.ts` (`resolveNamespace()`), which returns null
today. Porting means lifting a C++ array into JSON or generated TS; the
C++ comments say the table is permanent, so this is data plumbing, not
design work.

Neither table is large. Both are blocked on the same question: where does
generated data live in this repo - checked in, or emitted by a build
step? See §7.

## 7. Open questions

1. Canonical home for seed/digest (§4).
2. Checked-in vs generated tables (§6).
3. Expression semantics for unknown identifiers (§5.3).
4. Whether `ArchWord` should be `Uint8Array` or `number[]` (blocks
   D-310 in `compatibility/symbols.ts`; see reports/port-status-2023-01.md).

---

**See also:** [contents](../README.md) · [Compatibility matrix](compatibility-matrix.md) · [Known issues](../known-issues.md) · [Restoration notes](../restoration.md)
