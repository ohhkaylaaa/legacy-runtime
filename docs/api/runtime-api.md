# Runtime API

Reference for the TypeScript restoration's public surface
(`restoration/src/`). Signatures are as of 0.9.0-rc.1. Status markers:

- **works** — typechecks and behaves per the C++ reference;
- **partial** — present, documented gaps;
- **broken** — does not typecheck or cannot run; the defect id is given.

The C++ equivalents are noted where they exist; this manual does not
document the C++ API separately because the headers are short and
readable, and because the port is where people actually get stuck.

## `runtime/init.ts`

### `initializeRuntime(options?: RuntimeOptions): RuntimeHandle`

```ts
interface RuntimeOptions {
  target?: string;            // default DEFAULT_TARGET ("x86_64.linux")
  manifestSource?: string;    // .lrm text; omit for builtin-only boot
  manifestName?: string;      // filename used in diagnostics
  strict?: boolean;           // warnings become errors
}
```

Builds the object graph in a fixed order: architecture (throws
`UnknownTargetError` for unknown targets) → compatibility gate →
registry registration (builtins first, then manifest modules) → returns
the handle. Nothing links yet; `boot()` does that.

Throws (rather than returning diagnostics) when:

- the manifest fails to parse, or any error-severity diagnostic exists;
- `strict` is set and any diagnostic exists;
- the compatibility gate rejects the schema or any legacy-shaped id;
- any registration fails (duplicate builtin, malformed version, ...).

This throw-happy shape is deliberate and matches the field loader's
observable behavior; the C++ `Runtime` instead returns `false` and fills
a diagnostics buffer. Two failure styles, one meaning.

**status: works** (the graph it builds cannot verify recovery yet - see
`verifyRecoveredKey`).

### `RuntimeHandle`

```ts
interface RuntimeHandle {
  readonly registry: ModuleRegistry;
  readonly architecture: ArchitectureAbstraction;
  readonly compat: CompatibilityLayer;
  readonly diagnostics: readonly Diagnostic[];
  boot(): string[];
  shutdown(): void;
}
```

`boot()` runs `registry.linkOrder()` and returns the boot order;
`LinkOrderError` on failure, registry left unlocked for repair-and-retry.
Calling `boot()` twice throws. C++ equivalent: `Runtime::boot()`
(stages included; the port's `boot()` is link-stage only so far).

### `verifyRecoveredKey(candidate, expectedDigestSha256): boolean`

Wraps `verifyAssembly()` from `internal/recovery.ts`.

**status: broken (D-320)** — the import line is missing, so the file
does not typecheck and the function would throw `ReferenceError` at
runtime. One line to fix; see migration §3 for why nobody has.

### `BUILTIN_MODULES`

The seven builtin descriptors (`core.manifest`, `core.arch`,
`core.diagnostics`, `core.linker`, `compat.hooks`, `compat.symbols`,
`recovery.stage`), versions pinned to `0.5.2` to track the reference
implementation rather than the package.

## `modules/registry.ts`

```ts
class ModuleRegistry {
  register(spec: ModuleDescriptor): boolean;
  find(id: string): ModuleDescriptor | undefined;
  resolve(requirement: string): ModuleDescriptor | undefined;
  linkOrder(): string[];              // throws LinkOrderError
  get isLocked(): boolean;
  get size(): number;
  get diagnostics(): readonly RegistryDiagnostic[];
  list(): readonly ModuleDescriptor[];
  reset(): void;
}
```

Semantics: [module-registry.md](../architecture/module-registry.md).
Note `register()` returns `false` and appends a diagnostic rather than
throwing - a C++-shaped API kept deliberately, because
`initializeRuntime()` wants to decide itself which failures are fatal.

**status: works.** No legacy id migration (D-304 lives in
`compatibility/layer.ts`, not here).

## `parser/`

```ts
function parse(source: string, file?: string): ParseResult;
function parseOrThrow(source: string, file?: string): ManifestNode;

interface ParseResult { ast: ManifestNode; diagnostics: Diagnostic[]; }
interface Diagnostic { file; line; col; message; severity: "error" | "warning"; }
```

Error recovery: a bad field is skipped to the next `;` or brace and
parsing continues, so one run reports every problem. `parseOrThrow`
throws on the first error-severity diagnostic. Expressions produce a
discriminated union (`Expression` in `parser/types.ts`) that the runtime
does not evaluate yet - rules parse and warn.

**status: works.** The most finished module in the tree; it is also the
only one with no C++ counterpart to disagree with.

## `internal/architecture.ts`

```ts
class ArchitectureAbstraction {
  constructor(target?: string);       // throws UnknownTargetError
  static supports(target: string): boolean;
  static targets(): readonly string[];
  static profileOf(target: string): TargetProfile | null;
  wordSize(): number;                 // KI-3 for armv6
  pointerAlign(): number;
  abi(): string;
  isLittleEndian(): boolean;
  endianMarker(): 0 | 1 | 2;          // 0 = unknown target
  capability(name: Capability): boolean;
  resolveNamespace(legacyKey: number): string | null;   // always null
  describe(): string;
}
```

**status: partial.** `resolveNamespace()` is a deliberate stub
(migration §6.2); everything else matches `legacy/include/architecture.hpp`.

## `compatibility/layer.ts`

```ts
class CompatibilityLayer {
  constructor(registry: ModuleRegistry);
  registerHook(hook: CompatHook): void;               // broken: D-301
  applyCompatPatch(id, request: CompatPatchRequest): void; // partial: D-303
  migrateModuleIds(ids: readonly string[]): string[];  // identity: D-304
  canLoadSchema(schema: string): boolean;
  registeredHooks(): readonly string[];
  canLoad(moduleIds): { ok: boolean; reason?: string };
}
```

`canLoad()` is the gate `initializeRuntime()` calls: it rejects
legacy-shaped ids (no dot) with a message that names D-304 instead of
letting link-time produce a misleading one.

**status: broken (D-301, D-302) and partial (D-303, D-304).** The file
header lists all four and is currently the most accurate count in the
tree.

## Error classes

| class | thrown by | meaning |
|-------|-----------|---------|
| `UnknownTargetError` | `ArchitectureAbstraction` | target not in `ABI_TABLE` |
| `LinkOrderError` | `ModuleRegistry.linkOrder()` | unresolved requirement, cycle, or double-lock; carries the diagnostics |
| `LexError` | lexer (caught by `parse`) | unrecoverable lexical error; becomes a diagnostic |

---

**See also:** [contents](../README.md) · [Symbols and recovery](symbols-and-recovery.md) · [Runtime lifecycle](../architecture/runtime-lifecycle.md) · [Known issues](../known-issues.md)
