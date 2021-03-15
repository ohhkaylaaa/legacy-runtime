# Architecture

**This is the March 2021 edition.** It describes the C++ implementation
as of 0.5.0. The port (when it exists) will get its own page.

## Layers

```
+--------------------------------------------------------------+
|  manifest / loader (field builds; not in this tree)          |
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

## Module registry

`ModuleRegistry` owns the module table. Registration order is recorded;
`link_order()` computes a dependencies-first order with registration
order as the tie-breaker, and locks the table.

Requirements resolve in two forms:

1. **module id** — `"core.manifest"`, exact match, unambiguous;
2. **provided symbol** — `"manifest.read"`, matched against every
   module's `provides` list; builtins win over externals.

Unresolved requirements are hard errors. Cycles are hard errors. A failed
`link_order()` does not lock the registry — that behavior is pinned by
`tests/test_registry.cpp` because it was wrong once.

## Recovery pipeline

Runs between `link` and `start`, once per boot.

```
rebuild → recovery → seal → verify
```

Each stage carries a *stage word*: a short byte string that the manifest
stores in encoded form in its `recovery` section. The runtime decodes
each word (`restore_symbol()`), concatenates the results **in pipeline
order**, and compares a digest of the assembled key against the value
recorded in `legacy/include/recovery.hpp`.

Details that matter:

- **Encoding.** XOR against two key bytes selected from the
  architecture seed by `(stage + index)` parity. The parity includes the
  stage: a word moved to another stage stops decoding. This is
  obfuscation for manifest hygiene, not cryptography.
- **Order.** The pipeline table in `legacy/core/runtime.cpp` and the
  `RecoveryStage` enum agree today; nothing enforces that they stay in
  agreement (tracker REC-14).
- **Failure policy.** A digest mismatch aborts the boot. Missing stage
  words do not — manifests without a recovery section are normal since
  0.7, and 0.4.x manifests only embed the seal word.

## Diagnostics

`Diagnostics::add()` appends one line per event, prefixed by stage name.
The prototype's dispatch-log shape (`{stage, id, status, error?}`) is
still visible in the parser's diagnostics; the two formats have never
been unified.

## Design rules (2021)

1. Profiles are compile-time constants; no hot-plugged targets.
2. The recovery seed and digest never rotate; see `recovery.hpp` for why.
3. The C++ tree is the reference. Ports reconcile *toward* it unless a
   documented decision says otherwise.
