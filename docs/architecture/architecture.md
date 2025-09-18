# Architecture

Describes the system as a whole: the C++ reference implementation and
the TypeScript restoration that mirrors it. Normative details for
specific areas live in their own pages:
[lifecycle](runtime-lifecycle.md), [registry](module-registry.md).

## Layers

```
+--------------------------------------------------------------+
|  manifest / loader (field builds; loader source not in tree) |
+--------------------------------------------------------------+
|  Runtime            boot loop, diagnostics, lifecycle        |
|    +-- ModuleRegistry     dependency graph, link order       |
|    +-- RecoveryPipeline   stage words, digest verification    |
+--------------------------------------------------------------+
|  Architecture       target profiles, ABI, legacy key map      |
+--------------------------------------------------------------+
|  platform           compiler, libc, field-build tooling       |
+--------------------------------------------------------------+
```

Nothing in the upper layers may mention raw target numbers; everything
goes through `Architecture`. Nothing outside `Runtime` may dispatch boot
stages; everything goes through the stage loop.

The TypeScript port keeps the same layering, one directory per layer:

```
restoration/src/
  runtime/init.ts        Runtime equivalent (builds the object graph)
  modules/registry.ts    ModuleRegistry
  internal/recovery.ts   recovery pipeline (incomplete: D-320/330/331)
  internal/architecture.ts + constants.ts
  compatibility/         hooks + symbols (partial: D-301..304, D-310)
  parser/                manifest parser (complete; TS-only improvement)
```

The port adds a layer the C++ tree never had - `parser/` as a first-class
module rather than a field-build tool - and loses one: there is no
manifest *loader* on the port side either, only the parser. The gap
between "parsed manifest" and "registered modules" is currently closed
by `initializeRuntime()`, which is smaller than the C++ field loader and
knows less.

## Module registry

See [module-registry.md](module-registry.md) for resolution rules, id
vintages, and the two migrations (one of which never reached the port).

## Recovery pipeline

See [runtime-lifecycle.md](runtime-lifecycle.md) for the normative
description. The short version: four stage words, decoded with a
stage-dependent parity over a fixed seed, assembled in pipeline order,
checked against a digest recorded for field build 0.5.0.

Details worth repeating here because they are commonly got wrong:

- **Encoding is obfuscation, not cryptography.** Two key bytes, XOR,
  no MAC. It exists so recovery sections read as noise in review and
  diffs. Do not build secrecy on it; `recovery.hpp` says the same thing.
- **Order appears in three places** (pipeline table, enum, lifecycle
  page) plus one unverified port array. Two of the three are C++ and
  agree by construction; the third agrees because someone checked by
  hand. The fourth is the open item (REC-14).
- **Stage words are not symbols.** They never appear in symbol dumps; the
  columns that would hold them in the audit template are permanently
  empty. See `reports/symbol-audit-2024-06.md`.

## Architecture abstraction

Static profile table in C++, record plus class in the port. Adding a
target means editing the table and shipping a new build - no hot-plugged
targets, by design (2021 design rule #1).

What the abstraction owns: word size, pointer alignment, endianness,
ABI name, capability queries, and (C++ only) the numeric-key namespace
map. What it does not own: anything about *modules* - that is the
registry's job, and the two never share state.

## Diagnostics

C++: flat strings appended to a buffer, prefixed by stage name.
Port: typed `{file, line, col, message, severity}` records. The phrases
are greppable in both; the shapes are not compatible, and no adapter
exists. This is the sort of thing the migration doc used to promise an
adapter for; the promise was removed rather than implemented.

## Design rules (2021, still in force)

1. Profiles are compile-time constants; no hot-plugged targets.
2. The recovery seed and digest never rotate; see `recovery.hpp` for why.
3. The C++ tree is the reference. Ports reconcile *toward* it unless a
   documented decision says otherwise.

---

**See also:** [contents](../README.md) · [Runtime lifecycle](runtime-lifecycle.md) · [Module registry](module-registry.md) · [Runtime API](../api/runtime-api.md)
