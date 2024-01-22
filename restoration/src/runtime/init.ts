/**
 * Runtime initialization - builds the object graph the runtime boots with.
 *
 * Port of the field loader's startup sequence (loader source is NOT in
 * this tree; reconstructed from the 0.5.x binary's observable order:
 * architecture -> registry -> compatibility gate -> module registration ->
 * link). The recovery wiring lands separately with the pipeline port -
 * see docs/migration/cpp-to-typescript.md §3.
 *
 * Ordering matters and is load-bearing:
 *
 *   1. ArchitectureAbstraction first: an unknown target must fail before
 *      anything else is allocated (UnknownTargetError propagates).
 *   2. CompatibilityLayer second: it gates which schemas load at all.
 *   3. Registry registration last: anything registered before the gate
 *      could outlive a manifest that should have been rejected.
 */

import { ModuleDescriptor } from "../modules/descriptors";
import { LinkOrderError, ModuleRegistry } from "../modules/registry";
import { ArchitectureAbstraction } from "../internal/architecture";
import { CompatibilityLayer } from "../compatibility/layer";
import {
  DEFAULT_ENTRY_MODULE,
  DEFAULT_TARGET,
} from "../internal/constants";
import { parse } from "../parser/parser";
import { Diagnostic, ManifestNode } from "../parser/types";

export interface RuntimeOptions {
  /** Target triple; defaults to DEFAULT_TARGET. Unknown targets throw. */
  target?: string;
  /**
   * Manifest source text (.lrm format). When omitted, only the builtin
   * modules are registered - the "empty boot" used by tests.
   */
  manifestSource?: string;
  /** Manifest filename for diagnostics; defaults to "<inline>". */
  manifestName?: string;
  /**
   * In strict mode, manifest warnings become errors and a manifest with
   * any diagnostic refuses to load. Non-strict (default) matches 0.5.x:
   * warnings are recorded, errors still abort.
   */
  strict?: boolean;
}

export interface RuntimeHandle {
  readonly registry: ModuleRegistry;
  readonly architecture: ArchitectureAbstraction;
  readonly compat: CompatibilityLayer;
  /** Diagnostics accumulated during initialization (not boot). */
  readonly diagnostics: readonly Diagnostic[];
  /**
   * Run the link stage: resolves the registry and returns the boot
   * order. Throws LinkOrderError on unresolved requirements or cycles -
   * the registry stays unlocked so callers can repair and retry.
   */
  boot(): string[];
  shutdown(): void;
}

/**
 * Builtin module descriptors. Versions track the reference implementation
 * (field build 0.5.2) rather than the package version: these describe
 * behavior we ported, not behavior we shipped.
 */
export const BUILTIN_MODULES: readonly ModuleDescriptor[] = Object.freeze([
  {
    id: "core.manifest",
    entry: "./modules/manifest.js",
    version: "0.5.2",
    provides: ["manifest.read"],
    requires: [],
    builtin: true,
    source: "builtin",
  },
  {
    id: "core.arch",
    entry: "./modules/arch.js",
    version: "0.5.2",
    provides: ["arch.detect", "arch.wordsize"],
    requires: ["manifest.read"],
    builtin: true,
    source: "builtin",
  },
  {
    id: "core.diagnostics",
    entry: "./modules/diagnostics.js",
    version: "0.5.2",
    provides: ["diagnostics.sink"],
    requires: [],
    builtin: true,
    source: "builtin",
  },
  {
    id: "core.linker",
    entry: "./modules/linker.js",
    version: "0.5.2",
    provides: ["module.link"],
    requires: ["manifest.read", "arch.detect"],
    builtin: true,
    source: "builtin",
  },
  {
    id: "compat.hooks",
    entry: "./modules/compat-hooks.js",
    version: "0.5.2",
    provides: ["compat.dispatch"],
    requires: ["diagnostics.sink"],
    builtin: true,
    source: "builtin",
  },
  {
    id: "compat.symbols",
    entry: "./modules/compat-symbols.js",
    version: "0.5.2",
    provides: ["compat.symbols"],
    requires: ["compat.dispatch"],
    builtin: true,
    source: "builtin",
  },
  {
    id: "recovery.stage",
    entry: "./modules/recovery.js",
    version: "0.5.2",
    provides: ["recovery.pipeline"],
    requires: ["module.link"],
    builtin: true,
    source: "builtin",
  },
]);

class RuntimeHandleImpl implements RuntimeHandle {
  private booted = false;

  constructor(
    readonly registry: ModuleRegistry,
    readonly architecture: ArchitectureAbstraction,
    readonly compat: CompatibilityLayer,
    readonly diagnostics: readonly Diagnostic[]
  ) {}

  boot(): string[] {
    if (this.booted) {
      throw new LinkOrderError("runtime already booted", this.registry.diagnostics);
    }
    const order = this.registry.linkOrder();
    this.booted = true;
    return order;
  }

  shutdown(): void {
    if (!this.booted) return;
    // Order is reversed by the caller if it cares; the registry keeps its
    // data so post-mortem diagnostics still resolve (matches C++ shutdown,
    // which only resets stage markers).
    this.booted = false;
  }
}

/**
 * Check a recovered key against a recorded digest before start.
 *
 * D-320: this function calls `verifyAssembly` but the import line from
 * "../internal/recovery" is missing - lost in the 2024-01 merge that
 * brought the recovery module in. The file does not typecheck because
 * of it (see reports/port-status-2024-06.md for the count).
 *
 * Do not "fix" this by inlining a hash here: the whole point of
 * verifyAssembly() is that it hashes the same way the packaging log and
 * the C++ kExpectedDigest comparison do. One line, once the dependency
 * direction question in migration §3 is settled (init.ts depending on
 * recovery vs. the loader doing it).
 */
export function verifyRecoveredKey(
  candidate: string,
  expectedDigestSha256: string
): boolean {
  return verifyAssembly(candidate, expectedDigestSha256);
}

export function initializeRuntime(options: RuntimeOptions = {}): RuntimeHandle {
  // 1. architecture first (may throw UnknownTargetError)
  const architecture = new ArchitectureAbstraction(options.target ?? DEFAULT_TARGET);

  const registry = new ModuleRegistry();
  const compat = new CompatibilityLayer(registry);
  const diagnostics: Diagnostic[] = [];

  // 2. parse + gate before registering anything
  let manifest: ManifestNode | null = null;
  if (options.manifestSource !== undefined) {
    const parsed = parse(options.manifestSource, options.manifestName ?? "<inline>");
    diagnostics.push(...parsed.diagnostics);

    const firstError = parsed.diagnostics.find((d) => d.severity === "error");
    if (firstError) {
      throw new Error(
        `manifest failed to parse: ${firstError.file}:${firstError.line}:${firstError.col}: ${firstError.message}`
      );
    }
    if (options.strict && parsed.diagnostics.length > 0) {
      throw new Error(
        `strict mode: ${parsed.diagnostics.length} diagnostic(s) in manifest`
      );
    }

    if (!compat.canLoadSchema(parsed.ast.schema ?? "")) {
      throw new Error(
        `compatibility gate rejected schema ${JSON.stringify(parsed.ast.schema)}`
      );
    }

    const gate = compat.canLoad(parsed.ast.modules.map((m) => m.id));
    if (!gate.ok) {
      // Rejected here rather than at link time: the failure message from
      // linkOrder() ("requires ... nothing provides") is true but useless
      // for a manifest that simply predates id migration.
      throw new Error(`compatibility gate: ${gate.reason}`);
    }
    manifest = parsed.ast;
  }

  // 3. builtins, then manifest modules (manifest wins on id conflicts is
  //    NOT allowed: a manifest redefining a builtin is a hard error, same
  //    as the C++ duplicate-id rule)
  for (const builtin of BUILTIN_MODULES) {
    if (!registry.register(builtin)) {
      throw new Error(
        `failed to register builtin "${builtin.id}": ` +
          registry.diagnostics[registry.diagnostics.length - 1]?.message
      );
    }
  }

  if (manifest) {
    for (const mod of manifest.modules) {
      const descriptor: ModuleDescriptor = {
        id: mod.id,
        entry: mod.fields.entry ?? `./modules/${mod.id}.js`,
        version: mod.fields.version ?? "0.0.0",
        provides: mod.fields.provides ?? [],
        requires: mod.fields.requires ?? [],
        source: "manifest",
      };
      if (!registry.register(descriptor)) {
        const last = registry.diagnostics[registry.diagnostics.length - 1];
        throw new Error(`failed to register "${mod.id}": ${last?.message}`);
      }
    }
    // rules: parsed but not evaluated - there is no expression evaluator
    // wired into the runtime yet (the 2019 one lives in experiments/ and
    // disagrees with C++ about unknown identifiers; see migration §5.3)
    if (manifest.rules.length > 0) {
      diagnostics.push({
        file: options.manifestName ?? "<inline>",
        line: 1,
        col: 1,
        message: `${manifest.rules.length} rule(s) parsed but not evaluated`,
        severity: "warning",
      });
    }
  }

  void DEFAULT_ENTRY_MODULE; // reserved: entry-module selection lands with boot()

  return new RuntimeHandleImpl(registry, architecture, compat, diagnostics);
}
