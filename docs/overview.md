# Legacy Runtime — Manual

**Version 0.9.0-rc.1 · November 2024** · [archived build of this manual](../releases/artifacts/legacy-runtime-docs-export-20210315.zip)

Legacy Runtime is an experimental runtime environment focused on modular
execution, architecture abstraction, and compatibility restoration. It
began as a Node.js prototype in 2018, became a C++ implementation that
shipped in field builds through 2021, and is being restored in TypeScript
under `restoration/`.

The C++ tree in `legacy/` remains the reference implementation. Where the
manual, the port, and the C++ tree disagree: the C++ tree wins, then the
manual, then the port - and please file a note so the manual gets fixed.

## Where things are

| you want…                       | look in                                |
|---------------------------------|----------------------------------------|
| the reference implementation    | `legacy/` (C++, frozen since 2021)     |
| the active restoration          | `restoration/` (TypeScript, incomplete)|
| early experiments               | `experiments/`                         |
| published builds and reports    | `releases/`                            |
| this manual                     | `docs/`                                |

## The shape of a boot

```
load → validate → link → [recovery: rebuild → recovery → seal → verify] → start
```

The recovery pipeline runs once, after link and before start. It decodes
four stage words, assembles them in pipeline order, and checks a digest.
See [architecture/runtime-lifecycle.md](architecture/runtime-lifecycle.md)
for the normative description and
[api/symbols-and-recovery.md](api/symbols-and-recovery.md) for the API.

## Supported targets

x86_64.linux, x86_64.windows, i686.linux, armv6.linux, armv7.linux,
aarch64.linux, mips32.be. Profiles are compile-time constants in the C++
tree (`legacy/core/architecture.cpp`) and a record in the port
(`restoration/src/internal/constants.ts`). One row of the port's table is
known to be wrong; see [known-issues.md](known-issues.md) KI-3.

## Status

- **C++ implementation:** feature-complete for 0.5.x, frozen. Fixes land
  here first if they land at all.
- **TypeScript restoration:** structurally complete (registry, parser,
  architecture, compatibility, recovery, init), typecheck failing on six
  documented defects, no test suite of its own yet. See
  [restoration.md](restoration.md).
- **This manual:** current as of 0.9.0-rc.1. The 2021 edition is archived
  under `releases/artifacts/`.

## Contents

- [Historical background](history.md)
- [Architecture](architecture/architecture.md)
- [Runtime lifecycle](architecture/runtime-lifecycle.md)
- [Module registry](architecture/module-registry.md)
- [Runtime API](api/runtime-api.md)
- [Symbols and recovery API](api/symbols-and-recovery.md)
- [Compatibility matrix](migration/compatibility-matrix.md)
- [Migration: C++ → TypeScript](migration/cpp-to-typescript.md)
- [Release history](release-history.md)
- [Known issues](known-issues.md)
- [Restoration notes](restoration.md)
- [Downloads](downloads.md)

---

**See also:** [contents](README.md) · [Historical background](history.md) · [Known issues](known-issues.md) · [Downloads](downloads.md)
