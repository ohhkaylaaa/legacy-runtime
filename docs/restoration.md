# Restoration notes

How the restoration is being done, what state it is in, and where the
bodies are buried. This page is about *process*; the defect-by-defect
detail lives in `restoration/reports/` and [known-issues](known-issues.md).

## The shape of the effort

```
legacy/                    reference implementation (frozen 2021)
restoration/src/           the port (active line until 2024-11)
restoration/fragments/     source fragments kept outside the port tree
restoration/reports/       status reports, dated, allowed to go stale
docs/migration/            the plan, rewritten in place as it changes
releases/artifacts/        point-in-time packages and reports
```

## Method

1. **Port behavior, not code.** The C++ tests are the specification.
   Where the port differs, the difference is written down (migration §5,
   D-204) rather than smoothed over.
2. **Fail loudly.** Anything the port cannot do correctly should reject
   or throw with a defect id attached, not approximate. The compatibility
   gate exists because the alternative - unmigrated ids failing at link
   time with a true but useless message - wasted an afternoon once.
3. **Keep the reference frozen.** Fixes land in `legacy/` only when the
   port cannot proceed without them; none have been needed since 2021.
4. **Reports are dated and superseded, never edited.** `port-status-
   2023-01.md` still says three defects where the file header says four;
   the disagreement is data, and the later report says which number it
   is using and why.

## Custody rules (adopted 2023-09)

Stage words - the encoded payloads the recovery pipeline decodes - are
split across four custody points: two source rows, one frozen C++ table,
one packaged recovery log. The rule that came out of the rotation
incident:

> Nothing essential lives in exactly one copy, and nothing essential
> lives in a file that gets copied around unchecksummed.

The practical consequence: no single directory in this repository
contains enough to assemble a recovery key. The source tree has two of
four rows, the C++ tree has a third, and the fourth is inside a packaged
artifact alongside the digests recorded when it was cut. That is not
hostage-taking; it is the same arrangement the field builds used, and
the digests (in `recovery.hpp` and in the log) mean any reconstruction
can check itself without trusting whoever assembled it.

## Reports index

| report | date | says |
|--------|------|------|
| `port-status-2023-01.md` | 2023-01 | layer + symbols defect inventory; word-representation question opened |
| `fragment-relocation-2023-09.md` | 2023-09 | rotation incident; custody table; D-312 closed |
| `recovery-status-2024-06.md` | 2024-06 | pipeline port status; the defensible defect count (8) |
| `symbol-audit-2024-06.md` | 2024-06 | demangler coverage; D-310 narrowed to three options; KI-3 re-confirmed |

The reports disagree with each other, with `docs/`, and with the code in
various places. That is expected: they are dated snapshots. Reconciling
them is a report's supersession event, not an edit.

## What is actually complete

- **Parser** (`parser/`): complete, tested informally, no known defects.
  The only module with no C++ counterpart to drift from.
- **Registry** (`modules/`): complete against the four C++ rules; the
  missing id migration is tracked where it lives (D-304) and gated at
  the boundary.
- **Architecture** (`internal/architecture.ts`, `constants.ts`): complete
  except the numeric-key stub and KI-3.
- **Recovery** (`internal/recovery.ts`): decode rule ported and verified
  by hand against `architecture.cpp`; inert without the seed (D-330),
  assembly order unverified (D-331).
- **Compatibility** (`compatibility/`): reconstructed from headers we do
  not have; four known defects, two of them typecheck failures.
- **Init** (`runtime/`): builds the graph, gates schemas, one missing
  import (D-320).

Six typecheck errors in four files, zero test files, one manual. That is
the honest state as of the last commit of 2024-11.

## What a completion would look like

1. Seed and digest have one home each, both trees agree (migration §4).
2. `STAGE_ORDER` matches `s_recoveryPipeline` and a test enforces it
   (REC-14).
3. D-320 fixed in the direction migration §3 settles.
4. A test suite for the port - at minimum, the four registry rules and
   the decode rule as pinned by the C++ tests.
5. The reports reconciled into one status page, or explicitly declared
   archived-as-is.

Items 1-3 are review-time. Item 4 is the missing week of work. Item 5
is what this page is standing in for until someone does it.

---

**See also:** [contents](README.md) · [Known issues](known-issues.md) · [Runtime lifecycle](architecture/runtime-lifecycle.md) · [Migration status](migration/cpp-to-typescript.md)
