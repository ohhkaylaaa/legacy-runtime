/**
 * Module descriptors - the data the registry stores.
 *
 * Shape mirrors ModuleSpec in legacy/include/registry.hpp. Two fields are
 * TypeScript-only additions:
 *
 *   - `flags`     carried through from manifests; the C++ struct stores
 *                 flags inside the manifest loader, not the registry,
 *                 because the loader lived outside that tree;
 *   - `source`    where the descriptor came from ("manifest", "builtin",
 *                 "inline"). Diagnostics print it; the C++ diagnostics
 *                 reconstruct the same information from call sites.
 *
 * Note what is *not* here: legacy id migration. The C++ registry rewrites
 * pre-0.4 ids on registration (registry.cpp, kIdMigrations); the port has
 * no equivalent yet and the compatibility layer only stubs it. Loading a
 * pre-0.4 manifest through this registry registers the raw id.
 */

export type DescriptorSource = "manifest" | "builtin" | "inline";

export interface ModuleDescriptor {
  /** Post-migration form: "core.manifest", "io.vfs", ... */
  id: string;
  /** Relative entry path, exactly as the manifest wrote it. */
  entry: string;
  /** Semver-ish; the registry validates shape, not precedence. */
  version: string;
  provides: string[];
  requires: string[];
  /** Builtins satisfy shared requirements ahead of externals. */
  builtin?: boolean;
  flags?: string[];
  source?: DescriptorSource;
}

export interface RegistryDiagnostic {
  /** e.g. "register", "link-order" */
  phase: string;
  message: string;
  /** Module id the diagnostic is about, when there is one. */
  moduleId?: string;
}

export function isWellFormedId(id: string): boolean {
  return /^[a-z0-9][a-z0-9._-]*$/.test(id);
}

/** Cheap structural check; version *precedence* is not the registry's job. */
export function isWellFormedVersion(version: string): boolean {
  return /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version);
}
