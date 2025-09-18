# Legacy Runtime — documentation contents

The manual for this repository, version **0.9.0-rc.1**, frozen in
September 2025. Thirteen pages, all plain Markdown, all readable here on
GitHub — no site, no build step, no tooling required.

Where this manual and the code disagree, the code wins — and the
disagreement is probably filed under [Known issues](known-issues.md).

## Reading order

For anyone working through this tree from scratch:

1. [Overview](overview.md) — what the runtime is and where things live
2. [Historical background](history.md) — 2018 prototype to 2025 archive
3. [Known issues](known-issues.md) — open defects and stale status claims
4. [Runtime lifecycle](architecture/runtime-lifecycle.md) — one boot,
   stage by stage, including the recovery pipeline
5. [Restoration notes](restoration.md) — how the port was done, and
   where it stopped
6. [Migration status](migration/cpp-to-typescript.md) — what is left,
   and what is deliberately not being done

After that, take the [release history](release-history.md) for dates,
[Downloads](downloads.md) to fetch and verify the published artifacts,
and the two architecture pages — [Architecture](architecture/architecture.md)
and [Module registry](architecture/module-registry.md) — as reference.

## Contents

### Manual

| page | what it covers |
|------|----------------|
| [Overview](overview.md) | what this is, layout of the tree, how to read the manual |
| [Historical background](history.md) | year-by-year history, 2018–2025 |
| [Restoration notes](restoration.md) | method, state of the port, where the bodies are buried |
| [Known issues](known-issues.md) | KI- and D-numbered defects, open and closed |
| [Release history](release-history.md) | every tag, date, and field build |

### Architecture

| page | what it covers |
|------|----------------|
| [Architecture](architecture/architecture.md) | layers, the two trees, authority rules |
| [Runtime lifecycle](architecture/runtime-lifecycle.md) | stages of one boot; the recovery pipeline (normative) |
| [Module registry](architecture/module-registry.md) | ids, migrations, dependency resolution, boot order |

### API reference

| page | what it covers |
|------|----------------|
| [Runtime API](api/runtime-api.md) | public surface of the TypeScript port, with status markers |
| [Symbols and recovery](api/symbols-and-recovery.md) | demangler/symbol records and the stage-word pipeline |

### Migration

| page | what it covers |
|------|----------------|
| [C++ → TypeScript](migration/cpp-to-typescript.md) | the porting plan and its status |
| [Compatibility matrix](migration/compatibility-matrix.md) | targets, schemas, and what supports what |

### Files

| page | what it covers |
|------|----------------|
| [Downloads](downloads.md) | published artifacts: exact filenames, sizes, SHA-256 checksums |

## Fetching and verifying artifacts

Published files live in [`../releases/artifacts/`](../releases/artifacts/).
The catalogue — filenames, byte sizes, SHA-256 checksums, and what each
package contains — is [Downloads](downloads.md); the prose version is
[`../releases/README.md`](../releases/README.md).

Verify before you trust one:

```powershell
Get-FileHash -Algorithm SHA256 <file>   # compare against the table in docs/downloads.md
```

## Notes on reading this manual

- Status markers in the API pages are **claims**; when a page and the
  code disagree, the code is right and the page is an issue.
- Defect ids come in two vintages: `KI-n` (known-issues numbering) and
  `D-nnn` (migration-era numbering). Both are referenced from code and
  reports.
- Dates before 2021 are firmer than dates after; see
  [Historical background](history.md) for why.
- Repository overview and setup: [`../README.md`](../README.md).
