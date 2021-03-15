# Historical background

A short history of how the runtime got to where it is. Dates are from
commits and release tags where available, and from memory where not.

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
a seed and checked against a recorded digest. This is the piece that the
current restoration effort is mostly about.

## 2021 — refresh, then quiet

March: manual published for 0.5.0 (this document's first edition), docs
exported to static HTML.

May: the C++ tree goes into maintenance. Field builds continue; feature
work stops.

## 2022 and later

Planned: a TypeScript restoration of the runtime, keeping the C++ tree
as the reference implementation. Not covered by this edition of the
manual — see the tracker for the current state.
