# Historical background

A short history of how the runtime got to where it is. Dates are from
commits and release tags where available, and from memory where not.
Later sections were written after the fact; treat the 2018-2021 dates as
firmer than the rest.

## 2018 — prototype

March: the first public drop of the tree. A plain-JavaScript boot loop
(`experiments/runtime-v1/`) that reads a JSON manifest, builds a flat
module table, and runs four stages in manifest order. No dependency
resolution; module order *is* boot order.

July: stage constants and hook dispatch get pulled into `lifecycle.js`.
The dispatch log shape introduced here survives into the current
diagnostics format.

The prototype was always meant to be replaced. It exists now mostly as
evidence of which decisions were made before anyone knew better.

## 2019 — parser experiment

February: `experiments/parser/` starts, because hand-rolled `JSON.parse`
cannot express conditional includes or computed targets. Lexer,
recursive-descent parser with error recovery, and a grammar file that
claims to be normative.

August: value expressions for `when:` clauses. The evaluator takes a
deliberately loose position on missing identifiers (rule goes inactive);
the C++ side later takes the opposite position (hard error). This was
never reconciled and both behaviors are still in the tree.

November: the C++ implementation is imported as 0.3.1 — the shape that
field builds actually shipped.

## 2020 — modular architecture

January: the module registry (`legacy/include/registry.hpp`) is carved
out of `Runtime`. Dependency resolution, stable ordering, cycle
detection, hard errors on unresolved requirements.

June: the architecture abstraction (`legacy/include/architecture.hpp`).
Target profiles, ABI word sizes, and the numeric-key → namespaced-id
mapping for 0.2.x manifests.

October: the **recovery pipeline**. Four stages — rebuild, recovery,
seal, verify — run between link and start. Stage words are decoded with
a seed and checked against a digest recorded for field build 0.5.0. This
is the piece the current restoration effort is mostly about.

## 2021 — refresh, then quiet

March: manual published for 0.5.0 (first edition, archived as a docs
export under `releases/artifacts/`); a manifest audit fix ships as 0.5.1
after a seal word is found in the wrong stage.

May: 0.5.2, ABI table refresh. The C++ tree goes into maintenance; field
builds continue, feature work stops.

## 2022 — the port starts

February: `restoration/` is bootstrapped — strict tsconfig, constants,
entry point. The plan is in `docs/migration/cpp-to-typescript.md` and
has been rewritten in place several times since.

May–September: parser and registry port. The parser port fixes two bugs
the 2019 original still had; the registry port keeps all four behavioral
rules of the C++ original and drops one internal detour (D-204).

November: architecture abstraction ported, minus the numeric key table
(resolveNamespace stays a stub).

## 2023 — compatibility reality

January: the compatibility layer is reconstructed from field-build
headers we do not actually have. Four defects are catalogued the same
day (`reports/port-status-2023-01.md`), and the migration doc is already
disagreeing about how many there are.

April: 2023-Q1 compatibility sweep filed as an artifact.

June: runtime initialization lands; the gate rejects legacy-shaped ids
rather than letting them fail confusingly at link time.

September: an export-rotation incident truncates the staged symbol
export. Decision: stage words move out of source files and into
checksummed custody points (recovery log, frozen C++, the two source
rows). See `restoration/reports/fragment-relocation-2023-09.md`.

## 2024 — recovery port, paused

January: `internal/recovery.ts` lands with the decode rule intact and
two known defects (broken seed import, unverified assembly order).

June: status reports put the open-defect count at eight, six of them
typecheck failures. The number in the migration doc is still three.

November: this edition of the manual. The port is structurally complete
and not shippable; the seed question and the assembly-order
reconciliation are both waiting on review time, not code.

## What happens next (as planned in November 2024)

The open items are review-time, not code: answer the seed question
(migration §4), reconcile the assembly order with the C++ pipeline table
(REC-14), fix the one-line init wiring (D-320). After that, a test suite
for the port and a first green typecheck.

## 2025 — archival

February: CI workflow drafts land for the first time, six years after the
first commit. Nothing ever enables them.

May: the 0.9.0-rc.1 source package is cut into `releases/artifacts/`
(checksums in `docs/downloads.md`): full port tree, full legacy tree, the
2018 experiment sources, a per-file manifest, and the hand-assembled
recovery log that is deliberately not tracked here. `scripts/` grows the
pack and verify tooling in the same commit.

September: archival pass. README rewritten for the last time, changelog
reconstructed from the release table, LICENSE extended to 2025,
`package.json` bumped to the version the artifact already claimed. The
seed question (migration §4), the assembly-order reconciliation (REC-14),
and the init wiring (D-320) are all still open. So is the six-error
typecheck. Nobody picked them up.

The port ships nothing. The tree stays as described above.

---

**See also:** [contents](README.md) · [Overview](overview.md) · [Release history](release-history.md) · [Restoration notes](restoration.md)
