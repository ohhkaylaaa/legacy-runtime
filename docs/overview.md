# Legacy Runtime — Manual

**Version 0.5.0 · March 2021**

Legacy Runtime is an experimental runtime environment focused on modular
execution, architecture abstraction, and compatibility restoration. It
started as a Node.js prototype in 2018, became a C++ implementation that
shipped in field builds, and is currently being ported to TypeScript.

This manual is written for people who have to make the thing boot.
Where the manual and the source disagree, the source wins — and please
file a note so the manual gets fixed.

## Where things are

| you want…                     | look in                          |
|-------------------------------|----------------------------------|
| the original implementation   | `legacy/` (C++, frozen-ish)      |
| early experiments             | `experiments/`                   |
| published builds              | `releases/`                      |
| this manual                   | `docs/`                          |
| the port (not started yet)    | TBD                              |

## The shape of a boot

```
load → validate → link → [recovery pipeline] → start
```

The recovery pipeline (October 2020) runs once, after link and before
start, and is the reason this manual has a page about stage words at
all. See [architecture/architecture.md](architecture/architecture.md).

## Supported targets

x86_64.linux, x86_64.windows, i686.linux, armv6.linux, armv7.linux,
aarch64.linux, mips32.be. Profiles live in `legacy/core/architecture.cpp`
and are compile-time constants; adding a target means a new field build.

## Status

- C++ implementation: feature-complete for 0.5.x, in maintenance.
- Parser experiment: still experimental, not wired to anything.
- TypeScript port: designed, not started. See the tracker.

## Contents

- [Historical background](history.md)
- [Architecture](architecture/architecture.md)
- [Release history](release-history.md)
