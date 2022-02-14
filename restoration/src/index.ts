/**
 * Legacy Runtime - TypeScript restoration, package entry point.
 *
 * The restoration re-implements the runtime against the C++ tree in
 * `legacy/`, which stays the reference implementation. Module map:
 *
 *   modules/registry.ts        module registry (ported Jan 2022)
 *   parser/                    manifest parser (ported from experiments/)
 *   internal/architecture.ts   target profiles + ABI (ported)
 *   internal/constants.ts      shared constants (partial - see notes)
 *   internal/recovery.ts       recovery pipeline (ported late, incomplete)
 *   compatibility/             legacy compatibility layer (partial)
 *   runtime/init.ts            runtime initialization
 *
 * Nothing here is published; the package exists so `tsc` has somewhere to
 * put output. See docs/migration/cpp-to-typescript.md for what is ported,
 * what is stubbed, and what was never carried over.
 */

export * from "./internal/constants";
