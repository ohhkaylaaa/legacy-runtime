# Known issues

Cumulative list. Closed entries stay for archaeology. The numbering has
restarted twice; prefixes are the only thing keeping `KI-3` (2021) from
colliding with the D-numbers (2023+). Statuses here are **claims** - when
this page and the code disagree, the code is right and this page is an
issue.

## Open

### KI-3 — armv6 word size wrong in the port

`restoration/src/internal/constants.ts`, `ABI_TABLE["armv6.linux"].wordSize`
is `8`; the C++ table says `4`. `pointerAlign` (4) is correct, so the row
is internally inconsistent as well as wrong.

- Status claims, oldest first: "pending" (2023-Q1 compatibility report),
  "verified as FIXED in the C++ tree" (same report - true, but it is the
  *port* row that is wrong), "still pending, harmless" (2024-06 audit).
- Impact: `describe()` output and one diagnostics line lie for armv6.
  Nothing branches on it today. It will matter the moment a manifest
  writes pointer-sized integers.
- Fix: one number. It has not been one-numbered since 2022.

### REC-14 — pipeline order is not cross-checked anywhere

Three places state the recovery pipeline order (C++ pipeline table, C++
enum, lifecycle page) and one place states it *unverified*
(`STAGE_ORDER` in `internal/recovery.ts`, D-331). No test compares them.

- Impact: a wrong assembly order produces a key that decodes to
  printable garbage and fails the digest check - confusing, not
  dangerous. The port's array has been flagged as unverified since
  2024-01 and has not been checked since.
- Fix: one test that reads both arrays. See the lifecycle page for the
  authoritative order while you wait.

### REC-15 — `RecoveryStage` / `StageName` duplicated

The same four-name union exists in `internal/recovery.ts` and
`compatibility/symbols.ts`. Nothing keeps them in sync; they have not
drifted yet.

### D-301 / D-302 — undeclared names in `compatibility/layer.ts`

`CompatHook` and `NotImplementedError` were never declared. Four
typecheck errors, counted as two defects. See the file header; the fix
requires the missing field-build header (`compat_hooks.h`), which is not
in this repository.

### D-304 — `migrateModuleIds()` is the identity function

Promised in the file header, delivered as `[...ids]`. The gate
(`canLoad()`) rejects legacy-shaped ids first, so the failure mode is
loud - but the port still cannot load any pre-0.4 manifest.
Migration §6.1.

### D-310 — `ArchWord` never re-declared

`SymbolRecord.word` references a type that exists only in a header we do
not have. One typecheck error, one decision (`Uint8Array` vs
`number[]`); the 2024-06 audit recommends `number[]`. Migration §7.4.

### D-311 — demangler coverage

94.2% on the 0.5.2 export. Vendor-prefixed symbols pass through raw.
Tracked as wontfix-for-now: the misses are all in `_ZSt`/`_ZTV`/`_ZGV`
territory where guessing is worse than showing the raw form.

### D-320 — missing import in `runtime/init.ts`

`verifyRecoveredKey()` calls `verifyAssembly()` without importing it.
One line; blocked on migration §3 (which layer should depend on which).
One typecheck error.

### D-330 — `ARCHITECTURE_SEED` import is broken

`internal/recovery.ts` imports the seed from `constants.ts`, which never
received it (migration §4). One typecheck error, and every decode
function is inert until the seed question is answered. The import was
kept rather than deleted so the failure stays visible.

### D-331 — `STAGE_ORDER` unverified

See REC-14. The array and its warning comment shipped together in
2024-01; neither has moved since.

## Closed

### KI-1 — duplicate module id corrupted the table (closed 2020-01)

The 0.3 `Runtime::register_module` checked for duplicates but the map
insert still happened on some paths. Found by `test_registry.cpp` before
any field build shipped. Closed by the registry carve-out.

### KI-2 — block comment nesting (closed 2022-05)

The 2019 JS lexer stripped one level of nested `(* *)`. The TS port
handles depth properly; issue #41 from the parser experiment is the same
bug. Closed by the port, not by the original - the original still has it,
and `experiments/parser/` is frozen.

### KI-4 — `linkOrder()` locked the registry on failure (closed 2020-02)

A failed link made repair-and-retry impossible without rebuilding the
registry. Pinned by tests on both sides since. (Filed as KI-4 *after*
KI-3 because the number was allocated from a list that was itself wrong;
do not read order into this.)

### D-117 — off-by-one line positions on blank lines (closed 2022-05)

The JS parser filtered newline tokens after lexing, shifting reported
lines. Fixed by the port, which never tokenizes newlines. The original
still has it.

### D-204 — C++ link order does a reverse-then-restabilise detour (closed 2022-09, port-side)

The C++ computes a post-order, reverses it, then restabilises against
registration order. The port replaced this with a single stable drain
producing identical output. The C++ is untouched: it shipped, it is
tested, and "identical output" is a claim about tests we have, not about
proofs we do not.

---

**See also:** [contents](README.md) · [Restoration notes](restoration.md) · [Compatibility matrix](migration/compatibility-matrix.md) · [Symbols and recovery](api/symbols-and-recovery.md)
