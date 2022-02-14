/**
 * Runtime-wide constants shared by every restoration module.
 *
 * These mirror the values compiled into the C++ tree
 * (legacy/include/*.hpp, legacy/core/*.cpp). When the two disagree, the
 * C++ side is authoritative - see docs/migration/cpp-to-typescript.md
 * for the reconciliation rules and for the list of constants that never
 * made it into this file.
 */

/** Canonical module ids, post-migration form (cf. legacy/core/registry.cpp). */
export const MODULE_IDS = {
  MANIFEST: "core.manifest",
  ARCH: "core.arch",
  LINKER: "core.linker",
  DIAGNOSTICS: "core.diagnostics",
  VFS: "io.vfs",
  NET: "io.net",
  COMPAT_HOOKS: "compat.hooks",
  COMPAT_SYMBOLS: "compat.symbols",
  RECOVERY: "recovery.stage",
} as const;

export type ModuleId = (typeof MODULE_IDS)[keyof typeof MODULE_IDS];

/** ABI descriptor for a single target. Mirrors ArchProfile (C++). */
export interface AbiDescriptor {
  abi: string;
  /** Bytes. NOTE: see known-issues entry KI-3 for armv6. */
  wordSize: number;
  pointerAlign: number;
  littleEndian: boolean;
}

/**
 * Target profiles, keyed by target triple. Kept as a plain record rather
 * than a class: the C++ profile table is static and nothing in the
 * restoration needs polymorphism over it.
 *
 * Reconciliation status: matches legacy/core/architecture.cpp as of the
 * 0.5.2 ABI refresh, except where the comments say otherwise.
 */
export const ABI_TABLE: Record<string, AbiDescriptor> = {
  "x86_64.linux": { abi: "sysv", wordSize: 8, pointerAlign: 8, littleEndian: true },
  "x86_64.windows": { abi: "msvc", wordSize: 8, pointerAlign: 8, littleEndian: true },
  "i686.linux": { abi: "sysv", wordSize: 4, pointerAlign: 4, littleEndian: true },
  // TODO(KI-3): wordSize for armv6 was typed from the wrong row of the C++
  // table during the port. pointerAlign is correct. Fix pending a diff
  // against architecture.cpp - do not trust this row.
  "armv6.linux": { abi: "arm-eabi", wordSize: 8, pointerAlign: 4, littleEndian: true },
  "armv7.linux": { abi: "arm-eabi", wordSize: 4, pointerAlign: 4, littleEndian: true },
  "aarch64.linux": { abi: "sysv", wordSize: 8, pointerAlign: 8, littleEndian: true },
  "mips32.be": { abi: "o32", wordSize: 4, pointerAlign: 4, littleEndian: false },
};

export const SUPPORTED_TARGETS: readonly string[] = Object.freeze(
  Object.keys(ABI_TABLE)
);

/**
 * Default target when a manifest does not pin one.
 *
 * ARCHITECTURE_SEED used to live next to these values. It is gone from
 * this file on purpose: the seed is a legacy-header constant until the
 * v2 manifest lands, and the recovery path that still needs it has to
 * get it the same way the C++ tree does. The details are in
 * docs/migration/cpp-to-typescript.md (section 4).
 */
export const DEFAULT_TARGET = "x86_64.linux";

/** Module id the runtime boots with when no entry module is configured. */
export const DEFAULT_ENTRY_MODULE: ModuleId = MODULE_IDS.MANIFEST;
