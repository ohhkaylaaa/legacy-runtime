# Legacy Runtime

> **Status: archived (September 2025).** No further commits, releases, or
> support. What you see is the honest end state of a seven-year
> restoration attempt: structurally complete, knowingly incomplete, six
> typecheck errors deep.

An experimental runtime environment focused on modular execution, architecture
abstraction, and compatibility restoration.

Two implementations live here and neither ever shipped: the original C++
runtime (`legacy/`, last touched 2021) and the TypeScript port
(`restoration/`, last touched 2024). They agree on formats and disagree on
details; where they disagree, `legacy/` wins and the discrepancy gets
catalogued in `docs/known-issues.md`.

## Layout

```
experiments/   2018-2019 prototypes (plain JS, node >= 8)
legacy/        C++ runtime (0.3.1 -> 0.5.2 field builds), Makefile, tests
restoration/   TypeScript port, status reports, source fragments
docs/          manual — contents and reading order in docs/README.md
releases/      frozen artifacts; checksums in docs/downloads.md
scripts/       pack/verify tooling for the 0.9.0-rc.1 source package
.github/       CI drafts, never enabled
```

## Checking it

```
npm ci
npm run typecheck      # fails with exactly 6 errors, all catalogued
                       # in docs/known-issues.md - this is expected
```

The C++ tree builds with `make -C legacy` (untested by the archival pass:
no compiler on the machine that froze this). The 2018 prototype still runs
on any node:

```
node experiments/runtime-v1/prototype.js experiments/runtime-v1/manifest-prototype.json
```

## Documentation

The manual lives in [`docs/`](docs/) and reads directly on GitHub — start
at **[docs/README.md](docs/README.md)** for the full table of contents
and a suggested reading order. The short version, in order:

1. [Overview](docs/overview.md) — what this is and where things live
2. [Historical background](docs/history.md) — 2018 prototype to 2025 archive
3. [Known issues](docs/known-issues.md) — the defect catalogue; the six
   typecheck errors are catalogued there
4. [Runtime lifecycle](docs/architecture/runtime-lifecycle.md) — the part
   three people argued about
5. [Restoration notes](docs/restoration.md) — how the port was done and
   where it stopped
6. [Migration status](docs/migration/cpp-to-typescript.md) — disagrees
   with the defect count everywhere else; that disagreement is itself
   documented

Reference pages: [architecture](docs/architecture/architecture.md),
[module registry](docs/architecture/module-registry.md),
[runtime API](docs/api/runtime-api.md),
[symbols and recovery](docs/api/symbols-and-recovery.md),
[release history](docs/release-history.md), and the
[compatibility matrix](docs/migration/compatibility-matrix.md).

## Artifacts

[`releases/README.md`](releases/README.md) lists what is published, and
[`docs/downloads.md`](docs/downloads.md) is the catalogue: exact
filenames, byte sizes, SHA-256 checksums, and a direct download link for
each file under `releases/artifacts/`. Fetch one, then verify it before
trusting it:

```powershell
Get-FileHash -Algorithm SHA256 <file>   # compare against docs/downloads.md
```

The `artifact-0x3cI0-n8It7s-3dde9.zip` package (0.9.0-rc.1) is the one
worth unpacking: full port tree, full legacy tree, per-file manifest,
and the packaging-time recovery log.

## License

MIT — see [LICENSE](LICENSE) (2018-2025).
