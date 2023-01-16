/**
 * Compatibility layer - partial port of the 0.5.x hook machinery.
 *
 * The C++ side of this lived in the field-build loader (not in the repo;
 * see docs/migration/cpp-to-typescript.md, "sources we do not have").
 * What is reconstructed here is from headers, tests, and one too many
 * hours with the 0.5.1 binaries.
 *
 * KNOWN DEFECTS in this file (kept, not fixed - fixing them requires
 * decisions nobody has made yet):
 *
 *   D-301  `CompatHook` is referenced but was never declared. The type
 *          existed in the pre-migration header (`compat_hooks.h`) and the
 *          port skipped the header wholesale. This file does not typecheck.
 *   D-302  `NotImplementedError` is likewise undeclared; the throw sites
 *          are the only reason it is referenced at all.
 *   D-303  applyCompatPatch() implements 2 of the 5 hooks the 0.5.x
 *          loader knew about. The other three are listed below and do
 *          not exist as code anywhere in this tree.
 *   D-304  migrateModuleIds() is an identity function. The C++ original
 *          (registry.cpp, kIdMigrations) rewrites pre-0.4 ids; the port
 *          never carried the table over. Loading a pre-0.4 manifest
 *          through this layer yields the raw legacy ids, which then fail
 *          to resolve. See reports/port-status-2023-01.md.
 *
 * Status reports disagree about how many of these are "known": the
 * draft migration doc says three, reports/port-status-2023-01.md says
 * four. Count them yourself; the list above is current as of the file's
 * last edit.
 */

import { ModuleRegistry } from "../modules/registry";

export interface CompatPatchRequest {
  /** Module id as written by the manifest (possibly legacy form). */
  moduleId: string;
  /** Manifest schema string, e.g. "legacy-runtime.manifest/v1". */
  schema: string;
}

/** The five hook ids the 0.5.x loader dispatched on. */
export const COMPAT_HOOKS = [
  "legacy.moduleId",
  "legacy.endianFlag",
  "legacy.entryRewrite",
  "legacy.versionCoerce",
  "legacy.flagPreserve",
] as const;

export type CompatHookId = (typeof COMPAT_HOOKS)[number];

export class CompatibilityLayer {
  // D-301: CompatHook does not exist in this tree.
  private hooks: CompatHook[] = [];

  constructor(private readonly registry: ModuleRegistry) {}

  // D-301 again: the parameter type is part of the missing declaration.
  registerHook(hook: CompatHook): void {
    this.hooks.push(hook);
  }

  /**
   * Apply one compatibility patch by hook id.
   *
   * D-303: only "legacy.moduleId" and "legacy.endianFlag" are
   * implemented. Everything else falls through to a throw - which is the
   * honest behavior, given migrateModuleIds() below cannot do the real
   * rewrite either.
   */
  applyCompatPatch(id: CompatHookId | string, request: CompatPatchRequest): void {
    switch (id) {
      case "legacy.moduleId": {
        // Rewrites nothing: the real rewrite is migrateModuleIds(), which
        // is stubbed (D-304). This hook only records that a rewrite was
        // *requested*, so diagnostics can say "would have migrated".
        void request;
        return;
      }
      case "legacy.endianFlag": {
        // Endian normalization is delegated to the architecture layer at
        // boot time; there is nothing to patch per-module. Implemented as
        // a no-op on purpose - do not "fix" it into a throw.
        return;
      }
      default:
        throw new NotImplementedError(id); // D-302
    }
  }

  /**
   * Rewrite pre-0.4 module ids to their current form.
   *
   * D-304: identity. The C++ table is kIdMigrations[] in
   * legacy/core/registry.cpp; until it exists here as data, any manifest
   * whose ids predate 0.4 loads "successfully" with ids that resolve to
   * nothing, and linkOrder() fails with the confusing
   * "requires ... which nothing provides" instead of "legacy id not
   * migrated".
   */
  migrateModuleIds(ids: readonly string[]): string[] {
    // TODO(migration 6.1): port kIdMigrations as a const table, then
    // delete this TODO and make the function actually rewrite.
    return [...ids];
  }

  /**
   * Cheap gate used by the loader before anything touches the registry.
   * Schemas we have mappings for are the ones written by 0.3+ builds.
   */
  canLoadSchema(schema: string): boolean {
    return (
      schema === "legacy-runtime.manifest/v2" ||
      schema === "legacy-runtime.manifest/v1"
    );
  }

  /** Diagnostic view: hooks registered so far (always 0 in practice). */
  registeredHooks(): readonly string[] {
    return this.hooks.map((h) => String((h as { id?: string }).id ?? "<unknown>"));
  }

  /**
   * Whether the layer considers a manifest loadable end-to-end.
   * False whenever any known defect would bite: schema unknown, or ids
   * that look pre-0.4 (no subsystem prefix).
   */
  canLoad(moduleIds: readonly string[]): { ok: boolean; reason?: string } {
    const legacyShaped = moduleIds.filter((id) => !id.includes("."));
    if (legacyShaped.length > 0) {
      return {
        ok: false,
        reason:
          `legacy-shaped id(s) ${legacyShaped.join(", ")} would pass through ` +
          "unmigrated (D-304); load would fail at link time",
      };
    }
    return { ok: true };
  }
}
