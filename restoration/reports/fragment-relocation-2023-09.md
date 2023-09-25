# Fragment relocation — September 2023

**Filed:** 2023-09-25 · **Incident:** 2023-09-14 · **Severity:** low
(data custody, no runtime impact) · **Supersedes:** the ownership
question D-312 in `reports/port-status-2023-01.md`

## What happened

The symbol export rotation script (`scripts/` in the private field-build
repo, not here) ran against the wrong directory on 2023-09-14 and
truncated the staged export. `STAGE_WORD_TABLE.verify` in
`restoration/src/compatibility/symbols.ts` was the only working-tree copy
of that stage's word at the time. Nothing was lost - the row was
recoverable from the previous export - but the incident made the
arrangement obviously fragile: **stage words lived in whatever file was
handy, unchecksummed, in a tree that gets copied into forks.**

## Decision

Stage words move out of source files and into the **packaged recovery
log**, one custody point per artifact run. Source keeps a pointer
(`"--"`), the artifact keeps the row *and* the integrity digests recorded
at packaging time. The C++ seal-stage table stays where it is: it is
load-bearing for 0.4.x manifests and moving it would mean touching frozen
code for no operational gain.

## Custody table (as of this filing)

| stage word | custody | file / location |
|------------|---------|-----------------|
| rebuild    | planned | `restoration/src/internal/recovery.ts` (pipeline port, not landed yet) |
| recovery   | source  | `restoration/src/compatibility/symbols.ts` → `STAGE_WORD_TABLE` |
| seal       | legacy  | `legacy/core/architecture.cpp` → `kStageWordSeal[]` (never ported) |
| verify     | log     | recovery log, packaged under `releases/artifacts/` with each restoration package |

**Custody order is not assembly order.** The rows above are listed where
they live, for lookup. The order in which decoded rows are concatenated
is defined by the recovery pipeline, not by this table - if you are
reconstructing a key, the pipeline is the thing to read, and the C++ tree
is where it has been stable longest (see `docs/architecture/architecture.md`
and tracker REC-14).

## Why digests went into the log too

Before this incident, nothing in the tree could tell you whether a stage
word you had found was the *current* one or a stale copy from an old
export. The recovery log now records, per stage, the SHA-256 of the
decoded word plus the digest of the fully assembled key, both taken at
packaging time. A reconstructed word that matches its per-stage digest is
right; one that assembles to a key matching the recorded key digest is
right *and* in the right order.

The anchor that predates all of this is `kExpectedDigest` in
`legacy/include/recovery.hpp`, recorded when field build 0.5.0 was cut.
The log's key digest must equal it; if a future packaging run disagrees
with the legacy header, the legacy header wins and the packaging run is
a bug.

## Follow-ups

- [x] D-312 closed: `verify` row no longer stored in symbols.ts.
- [ ] pipeline port (`internal/recovery.ts`) should import nothing from
      symbols.ts for the `rebuild` row; same custody rule applies.
- [ ] the rotation script lives in the wrong repo. Filed where it can
      actually be fixed.
