# Changelog

All notable changes to this tree, reconstructed from `docs/release-history.md`
and the commit log during the 2025-09 archival pass. Dates are tag dates
where a tag exists, commit dates otherwise. The project follows neither
SemVer nor a release schedule; version numbers were assigned by whoever
remembered to bump `package.json`.

## [0.9.0-rc.1] — 2024-11-15 (source package cut 2025-05-27)

### Added

- `restoration/src/internal/recovery.ts`: stage decode rule ported from
  `seed_byte()`, with the custody map documented in-file. Carries D-330
  (broken seed import) and D-331 (unverified assembly order).
- Manual second edition: `docs/` restructured into overview, history,
  architecture, api, migration; `docs/downloads.md` for artifact checksums.
- `scripts/pack-artifact.ps1` + `scripts/verify-artifacts.ps1` and the
  `artifact-0x3cI0-n8It7s-3dde9.zip` source package.

### Known-broken (unchanged)

- Typecheck: 6 errors in 4 files, catalogued in `docs/known-issues.md`.
- D-320: init wiring rejects one legacy-shaped id (one line, never taken).
- KI-3: `armv6.linux` word size still wrong in the port's ABI table.

## [0.8.1] — 2024-06-14

- Recovery status report and symbol audit (`restoration/reports/`).
- No code fixes; the open-defect count was written down instead.

## [0.8.0] — 2023-09-28

- Stage-word custody move after the 2023-09-14 export-rotation incident:
  rows relocated to checksummed custody points, `symbols.ts` keeps `"--"`
  pointers. See `restoration/reports/fragment-relocation-2023-09.md`.

## [0.7.0] — 2023-01-20

- Compatibility layer scaffold (`restoration/src/compatibility/`).
- Defects D-301..D-312 filed the same week; migration doc draft.

## [0.6.0] — 2022-09-15

- Parser format bump; TS parser, tokens, and registry ports landed.
- `.lrm` accepted by the port; the C++ side was never taught the new format.

## [0.5.2] — 2021-05-04

- ABI table refresh (mips32.be endianness). Last field build.

## [0.5.1] — 2021-03-12

- Manifest audit found a seal word copied into the wrong stage - the exact
  failure `seed_byte()`'s stage-folded parity exists to surface.

## [0.5.0] — 2020-10-09

- Recovery pipeline: `s_recoveryPipeline`, `kArchitectureSeed`,
  `kExpectedDigest` recorded against this build.

## [0.4.0] — 2020-06-18

- Registry + architecture abstraction; cycle detection; legacy id migration.

## [0.3.1] — 2019-11-02

- First C++ field build. Source snapshot in `releases/artifacts/`.

## [0.2.0] — 2019-08-30

- Parser experiment tag; expression evaluation for `when:` clauses.

## [0.1.0] — 2018-05-21

- First tagged `runtime-v1` build; manifest array order = boot order.

## [Archived] — 2025-09-15

Repository frozen. The items in `docs/known-issues.md` marked open stayed
open; nobody picked them up. No rc.2 was cut and none is planned.
