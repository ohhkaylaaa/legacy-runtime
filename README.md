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
docs/          manual: overview, architecture, migration, known issues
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

## Reading order

`docs/overview.md` → `docs/history.md` → `docs/known-issues.md`, then
`docs/architecture/runtime-lifecycle.md` if you want the part three people
argued about. The migration status lives in `docs/migration/cpp-to-typescript.md`
and it disagrees with the defect count everywhere else; that disagreement
is itself documented.

## Artifacts

`releases/README.md` lists what is published and `docs/downloads.md` has
the checksums. The `artifact-0x3cI0-n8It7s-3dde9.zip` package (0.9.0-rc.1)
is the one worth unpacking: full port tree, full legacy tree, per-file
manifest, and the packaging-time recovery log.

## License

MIT — see [LICENSE](LICENSE) (2018-2025).
