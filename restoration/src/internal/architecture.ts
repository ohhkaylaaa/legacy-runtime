/**
 * Architecture abstraction - TypeScript port of legacy/include/architecture.hpp.
 *
 * The C++ class is a static-only namespace over a compile-time profile
 * table; the port uses a class because the runtime instantiates one per
 * boot with a resolved target, and because `instanceof` is cheaper to
 * grep for than a free-function module.
 *
 * What is ported:
 *   - profile lookup (exact match against ABI_TABLE);
 *   - word size / alignment / endianness accessors;
 *   - endian marker for the manifest format (1 = little, 2 = big, 0 =
 *     unknown target - same sentinel the C++ returns);
 *   - capability queries used by the compatibility layer.
 *
 * What is NOT ported (deliberate, see docs/migration/cpp-to-typescript.md):
 *
 *   - Architecture::namespace_for() - the pre-0.4 numeric key table
 *     (kLegacyKeys in legacy/core/architecture.cpp) is a compile-time
 *     array with no JSON representation yet. resolveNamespace() below
 *     exists so call sites compile, and returns null for every input
 *     until the table is lifted. Loading a 0.2.x manifest therefore
 *     cannot map its module keys through this layer at all - the
 *     compatibility layer is supposed to reject such manifests before
 *     they get here, and mostly does.
 */

import {
  ABI_TABLE,
  AbiDescriptor,
  DEFAULT_TARGET,
  SUPPORTED_TARGETS,
} from "./constants";

export interface TargetProfile {
  target: string;
  abi: string;
  wordSize: number;
  pointerAlign: number;
  littleEndian: boolean;
}

/** Capabilities the runtime asks about; values come from the profile. */
export type Capability =
  | "recovery-section"
  | "legacy-keys"
  | "strict-manifest"
  | "64-bit-time";

const CAPABILITY_DEFAULTS: Record<Capability, boolean> = {
  "recovery-section": true,
  "legacy-keys": false, // only ever true for pre-0.4 targets, none shipped
  "strict-manifest": true,
  "64-bit-time": true,
};

export class UnknownTargetError extends Error {
  constructor(readonly target: string) {
    super(`unknown target ${JSON.stringify(target)}; known: ${SUPPORTED_TARGETS.join(", ")}`);
    this.name = "UnknownTargetError";
  }
}

export class ArchitectureAbstraction {
  readonly target: string;
  private readonly descriptor: AbiDescriptor;

  constructor(target: string = DEFAULT_TARGET) {
    const found = ABI_TABLE[target];
    if (!found) throw new UnknownTargetError(target);
    this.target = target;
    this.descriptor = found;
  }

  static supports(target: string): boolean {
    return Object.prototype.hasOwnProperty.call(ABI_TABLE, target);
  }

  static targets(): readonly string[] {
    return SUPPORTED_TARGETS;
  }

  /** Mirrors ArchProfile::word_size. See KI-3 for the armv6 row. */
  wordSize(): number {
    return this.descriptor.wordSize;
  }

  pointerAlign(): number {
    return this.descriptor.pointerAlign;
  }

  abi(): string {
    return this.descriptor.abi;
  }

  isLittleEndian(): boolean {
    return this.descriptor.littleEndian;
  }

  /** 1 = little, 2 = big, 0 = unknown target (C++ endian_marker()). */
  endianMarker(): 0 | 1 | 2 {
    if (!this.descriptor) return 0;
    return this.descriptor.littleEndian ? 1 : 2;
  }

  capability(name: Capability): boolean {
    return CAPABILITY_DEFAULTS[name];
  }

  /** Exact-match profile lookup without constructing an instance. */
  static profileOf(target: string): TargetProfile | null {
    const found = ABI_TABLE[target];
    if (!found) return null;
    return {
      target,
      abi: found.abi,
      wordSize: found.wordSize,
      pointerAlign: found.pointerAlign,
      littleEndian: found.littleEndian,
    };
  }

  /**
   * Map a pre-0.4 numeric module key onto a namespaced id.
   *
   * NOT IMPLEMENTED - returns null for every input. The C++ side keeps
   * the table as kLegacyKeys[] in legacy/core/architecture.cpp; the port
   * needs it as data (JSON or generated TS) before this can do anything.
   * Until then, callers must treat a non-null result as impossible and
   * take the compatibility layer's rejection path instead.
   *
   * Deliberately not a `throw`: the one caller (compatibility/layer.ts)
   * branches on null, and a throw would turn "cannot map" into "boot
   * crashed" for manifests that used to load fine on 0.5.x.
   */
  resolveNamespace(_legacyKey: number): string | null {
    return null; // TODO(migration 6.2): port kLegacyKeys as data first
  }

  describe(): string {
    return (
      `${this.target} [${this.descriptor.abi}, ` +
      `${this.descriptor.wordSize * 8}-bit, ` +
      `${this.descriptor.littleEndian ? "little" : "big"}-endian]`
    );
  }
}
