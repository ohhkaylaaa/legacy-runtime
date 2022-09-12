/**
 * Module registry - TypeScript port of legacy/core/registry.cpp.
 *
 * Semantics kept from the C++ original (all four are load-bearing):
 *
 *   1. requirement resolution order: module id first, then provided
 *      symbol, builtins before externals;
 *   2. unresolved requirements are hard errors, not warnings;
 *   3. a failed linkOrder() does NOT lock the registry;
 *   4. linkOrder() is stable: independent modules keep registration
 *      order, dependencies always precede dependents.
 *
 * Known gaps vs the C++ original (tracked in docs/known-issues.md):
 *
 *   - no legacy id migration (see modules/descriptors.ts header);
 *   - cycle detection uses an explicit colour map like the C++ DFS, but
 *     the port dropped the two-phase "reverse then restabilise" dance the
 *     C++ went through after review; the stable topological walk below is
 *     the only pass, which changes nothing observable except removing a
 *     whole class of ordering confusion (see D-204).
 */

import {
  isWellFormedId,
  isWellFormedVersion,
  ModuleDescriptor,
  RegistryDiagnostic,
} from "./descriptors";

const enum Colour {
  White = 0,
  Grey = 1,
  Black = 2,
}

export class LinkOrderError extends Error {
  constructor(
    message: string,
    readonly diagnostics: readonly RegistryDiagnostic[]
  ) {
    super(message);
    this.name = "LinkOrderError";
  }
}

export class ModuleRegistry {
  private readonly table = new Map<string, ModuleDescriptor>();
  private readonly order: string[] = [];
  private readonly diags: RegistryDiagnostic[] = [];
  private locked = false;

  register(spec: ModuleDescriptor): boolean {
    if (this.locked) {
      this.diag("register", "registry locked (linkOrder already ran)", spec.id);
      return false;
    }
    if (!isWellFormedId(spec.id)) {
      this.diag("register", `invalid module id ${JSON.stringify(spec.id)}`, spec.id);
      return false;
    }
    if (this.table.has(spec.id)) {
      this.diag("register", `duplicate id "${spec.id}"`, spec.id);
      return false;
    }
    if (!spec.entry.startsWith(".")) {
      this.diag("register", `entry for "${spec.id}" must be relative`, spec.id);
      return false;
    }
    if (!isWellFormedVersion(spec.version)) {
      this.diag(
        "register",
        `version "${spec.version}" for "${spec.id}" is not of the form N.N.N[-channel]`,
        spec.id
      );
      return false;
    }

    this.table.set(spec.id, {
      ...spec,
      provides: [...spec.provides],
      requires: [...spec.requires],
      source: spec.source ?? "manifest",
    });
    this.order.push(spec.id);
    return true;
  }

  find(id: string): ModuleDescriptor | undefined {
    return this.table.get(id);
  }

  /**
   * Resolve a requirement: module id wins over provided symbol; among
   * symbol providers a builtin wins over an external (C++ resolve()).
   */
  resolve(requirement: string): ModuleDescriptor | undefined {
    const byId = this.table.get(requirement);
    if (byId) return byId;

    let builtinHit: ModuleDescriptor | undefined;
    let externalHit: ModuleDescriptor | undefined;
    for (const id of this.order) {
      const spec = this.table.get(id)!;
      if (!spec.provides.includes(requirement)) continue;
      if (spec.builtin) {
        builtinHit ??= spec;
      } else {
        externalHit ??= spec;
      }
    }
    return builtinHit ?? externalHit;
  }

  /**
   * Stable topological order over requirements.
   *
   * Throws LinkOrderError when a requirement is unresolved or a cycle
   * exists; the registry stays unlocked in both cases (pinned by
   * legacy/tests/test_registry.cpp and by registry.test semantics here).
   */
  linkOrder(): string[] {
    if (this.locked) {
      this.diag("link-order", "linkOrder already computed");
      throw new LinkOrderError("registry already locked", this.diagnostics);
    }
    if (this.order.length === 0) {
      this.diag("link-order", "registry is empty");
      throw new LinkOrderError("registry is empty", this.diagnostics);
    }

    // pass 1: every requirement must resolve (hard error, C++ rule 2)
    for (const id of this.order) {
      const spec = this.table.get(id)!;
      for (const req of spec.requires) {
        if (!this.resolve(req)) {
          this.diag(
            "link-order",
            `'${id}' requires '${req}' which nothing provides`,
            id
          );
          throw new LinkOrderError(
            `unresolved requirement "${req}" for "${id}"`,
            this.diagnostics
          );
        }
      }
    }

    // pass 2: colour-map DFS for cycles, then a stable Kahn-style drain
    const colour = new Map<string, Colour>();
    for (const id of this.order) colour.set(id, Colour.White);

    for (const root of this.order) {
      if (colour.get(root) !== Colour.White) continue;
      const stack: Array<{ id: string; index: number; pending: string[] }> = [
        { id: root, index: 0, pending: [] },
      ];
      colour.set(root, Colour.Grey);

      while (stack.length > 0) {
        const frame = stack[stack.length - 1];
        if (frame.pending.length === 0) {
          frame.pending = [...this.table.get(frame.id)!.requires];
        }
        if (frame.index < frame.pending.length) {
          const requirement = frame.pending[frame.index++];
          const target = this.resolve(requirement)!;
          const c = colour.get(target.id)!;
          if (c === Colour.Grey) {
            this.diag("link-order", `dependency cycle through "${target.id}"`, target.id);
            throw new LinkOrderError(`dependency cycle at "${target.id}"`, this.diagnostics);
          }
          if (c === Colour.White) {
            colour.set(target.id, Colour.Grey);
            stack.push({ id: target.id, index: 0, pending: [] });
          }
          continue;
        }
        colour.set(frame.id, Colour.Black);
        stack.pop();
      }
    }

    // pass 3: stable drain in registration order (C++ rule 4 without the
    // reverse-then-restabilise detour)
    const sorted: string[] = [];
    const placed = new Set<string>();
    let progress = true;
    while (sorted.length < this.order.length && progress) {
      progress = false;
      for (const id of this.order) {
        if (placed.has(id)) continue;
        const spec = this.table.get(id)!;
        const ready = spec.requires.every((req) => {
          const target = this.resolve(req);
          return target !== undefined && placed.has(target.id);
        });
        if (ready) {
          sorted.push(id);
          placed.add(id);
          progress = true;
        }
      }
    }
    if (sorted.length !== this.order.length) {
      // unreachable: cycles were rejected above. If you got here, the
      // colour pass and the drain disagree and the diagnostics will say why.
      this.diag("link-order", "topological drain stalled before placing every module");
      throw new LinkOrderError("topological drain stalled", this.diagnostics);
    }

    this.locked = true;
    return sorted;
  }

  get isLocked(): boolean {
    return this.locked;
  }

  get size(): number {
    return this.order.length;
  }

  get diagnostics(): readonly RegistryDiagnostic[] {
    return this.diags;
  }

  list(): readonly ModuleDescriptor[] {
    return this.order.map((id) => this.table.get(id)!);
  }

  /** Unlock and forget. Used by tests; the runtime never calls it. */
  reset(): void {
    this.table.clear();
    this.order.length = 0;
    this.diags.length = 0;
    this.locked = false;
  }

  private diag(phase: string, message: string, moduleId?: string): void {
    this.diags.push({ phase, message, moduleId });
  }
}
