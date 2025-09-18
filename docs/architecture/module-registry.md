# Module registry

The registry owns the module table, resolves requirements, and computes
the boot order. C++ original: `legacy/include/registry.hpp` +
`legacy/core/registry.cpp`. Port: `restoration/src/modules/registry.ts`.

## Identifiers

Current ids are dotted, subsystem-first: `core.manifest`, `io.vfs`,
`compat.symbols`. Shape: `[a-z0-9][a-z0-9._-]*`.

Three id vintages exist in the wild:

| vintage | example | registered by |
|---------|---------|---------------|
| 0.2.x bare | `manifest` | pre-registry field builds |
| 0.4.0+ prefixed | `core.manifest` | everything since |
| migration targets | `lr::core::manifest` | `namespace_for()` only (0.2.x *numeric keys*, a different migration - see below) |

Two migrations, both permanent:

1. **bare → prefixed.** `ModuleRegistry::migrate_module_id()` (C++,
   `kIdMigrations[]`) rewrites known bare ids on registration and records
   the rewrite in diagnostics. Unknown ids pass through - the registry
   has no opinion about ids it has never seen.
2. **numeric → namespaced.** `Architecture::namespace_for()` (C++,
   `kLegacyKeys[]`) maps 16-bit keys from 0.2.x manifests to
   `lr::`-namespaced ids. This one never landed in the port;
   `resolveNamespace()` returns null for every input (migration §6.2).

The port implements **neither**. `compatibility/layer.ts` promises
`migrateModuleIds()` and delivers the identity function (D-304). The
practical effect: a 0.2.x manifest loads through the port's compatibility
gate only if its ids are already prefixed, and fails at link time with
`requires ... which nothing provides` if they are not. The gate rejects
ids that *look* bare before that happens, with a better message - see
`CompatibilityLayer.canLoad()`.

## Resolution order

A requirement string resolves in this order:

1. exact module id;
2. provided symbol, scanning registrations; among providers, a
   **builtin** wins over an external.

Both sides implement this identically. The builtin-first rule exists
because two modules in the field manifests both provided `module.link`
from 0.4.0 through 0.5.1, and the linker had to be deterministic.

## link order

`linkOrder()` returns a dependencies-first ordering with registration
order as the tie-breaker, then **locks** the registry.

Failure rules, identical in both implementations:

- unresolved requirement → hard error (this was a design argument in
  2019; the C++ side took the hard-error position and the port followed;
  the 2019 JS evaluator in `experiments/` still takes the opposite one);
- dependency cycle → hard error, reported with the module it was found
  through;
- **a failed `linkOrder()` does not lock.** Pinned by tests on both
  sides because it was wrong once: an early version locked on failure and
  made retry-after-fix impossible without rebuilding the registry.

The two implementations compute the same order. The C++ does it in three
movements (DFS post-order, reverse, restabilise); the port does a colour
pass for cycles and then a single stable drain (D-204, closed as
"equivalent output, less confusion"). If you ever find a manifest where
the two orders differ, that is a bug in one of them and the C++ is the
one that shipped.

## Version handling

- C++: shape unchecked at registration; `Runtime::stage_validate()`
  requires a version starting with a digit at boot.
- Port: shape checked at registration
  (`N.N.N` or `N.N.N-channel`), so `0.9.0-rc.1` passes and `next` does
  not.

Stricter earlier, same failures in practice for every manifest in the
wild. One observed difference: the port rejects the experimental
`version: v2` form that one 2019 prototype manifest used. That manifest
was never converted and no copy survives in the tree; the rejection is
believed correct.

---

**See also:** [contents](../README.md) · [Architecture](architecture.md) · [Runtime lifecycle](runtime-lifecycle.md) · [Runtime API](../api/runtime-api.md)
