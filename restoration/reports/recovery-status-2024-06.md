# Recovery status — June 2024

**Filed:** 2024-06-10 · **Supersedes:** the recovery-related sections of
`port-status-2023-01.md` (that report stays for the layer defects it
inventoried) · **Next review:** when REC-14 closes or the seed question
is answered, whichever comes first.

## Where the pipeline port stands

| piece | state |
|-------|-------|
| `internal/recovery.ts` decode rule | ported, mirrors `seed_byte()` exactly (checked by hand against architecture.cpp, twice) |
| seed constant | **not moved** - still `kArchitectureSeed` in `legacy/include/recovery.hpp`; import in recovery.ts is knowingly broken (D-330, migration §4) |
| stage index mapping | ported, verified against the C++ enum |
| assembly order (`STAGE_ORDER`) | **not verified** - reconstructed from memory, contradicts the C++ pipeline table (D-331 / REC-14) |
| payloads | 1 of 4 owned by the port; see custody table below |
| digest check | ported as `verifyAssembly()`; expected value always passed in, never stored in the port |
| init wiring | D-320: missing import, file does not typecheck |

## Defect counts (they disagree on purpose - pick one and say which)

- `docs/migration/cpp-to-typescript.md` §3/§4 era: **3** layer defects.
- `compatibility/layer.ts` header: **4** layer defects (D-301..D-304).
- this report: **6** defects across the restoration tree as a whole
  (D-301, D-302, D-304, D-310, D-320, D-330) plus D-331, which is a
  *correctness* defect rather than a typecheck defect, plus KI-3.
- `npx tsc --noEmit`: reports **6 errors in 4 files**. The compiler
  counts error sites, not defects; it does not see D-304 or KI-3 at all
  because both are silent wrong behavior, not type errors.

If you need one number for a status page: **8 open defects, 6 of which
make `npm run typecheck` fail.**

## Custody of stage words (unchanged since 2023-09)

| stage | where the encoded row lives |
|-------|-----------------------------|
| rebuild | `internal/recovery.ts` → `STAGE_PAYLOADS` |
| recovery | `compatibility/symbols.ts` → `STAGE_WORD_TABLE` |
| seal | `legacy/core/architecture.cpp` → `kStageWordSeal[]` (never ported) |
| verify | packaged recovery log under `releases/artifacts/` |

Four custody points, three repositories-worth of history, zero copies in
any one place. That is the point: a fork of the source tree alone cannot
reconstruct a key, and neither can the artifacts alone.

## What "done" looks like for the recovery port

1. Seed question answered (one home, one value, both trees agree).
2. `STAGE_ORDER` reconciled with `s_recoveryPipeline` and REC-14 closed
   with a test that fails when they diverge.
3. D-320 fixed in whichever direction migration §3 settles.
4. A single documented assembly path so nobody has to read four custody
   reports to boot a manifest.

Items 1 and 2 are the ones with external dependencies (review time, not
code). Item 3 is one line. Item 4 keeps getting deferred because 1-3
exist.

## Open questions carried forward

- Should `verifyAssembly()` live in recovery.ts at all, or in a shared
  hashing module both init.ts and the packaging script import? (The
  packaging script hashes in PowerShell today; three implementations of
  "hash the assembled key" is two too many.)
- The C++ `run_recovery()` treats missing stage words as non-fatal and a
  digest mismatch as fatal. The port has no equivalent policy statement
  yet - do we mirror it exactly, or is the stricter "all four or throw"
  in `assembleKey()` the new behavior? Nobody has written this down
  either way.
