# Runtime lifecycle

**Normative description of one boot.** The C++ implementation
(`legacy/core/runtime.cpp`) is the executable form of this page; the port
follows it where the port is finished. If this page and the code
disagree, the C++ code wins and this page is a bug.

## Stages

| # | stage        | runs over        | failure policy |
|---|--------------|------------------|----------------|
| 1 | `load`       | module records   | never fails (records exist by the time boot runs) |
| 2 | `validate`   | each module      | first failure aborts the boot |
| 3 | `link`       | each module      | unresolved requirement aborts the boot |
| 3.5 | *recovery* | stage words      | digest mismatch aborts; missing words do not |
| 4 | `start`      | each module      | first failure aborts the boot |

Stage 3.5 is not a `Stage` enum value: the recovery pipeline is its own
pass with its own enum (`RecoveryStage`), inserted between link and
start. It runs exactly once.

## The recovery pipeline

```
rebuild → recovery → seal → verify
```

For each stage, in that order:

1. the stage's encoded word is fetched from wherever it is stored
   (manifest recovery section, or the fallback table for 0.4.x manifests);
2. it is decoded: `plain[i] = encoded[i] ^ seed_byte(stage, i)`;
3. the decoded text is appended to the assembled key.

When the manifest supplies a digest, the assembled key is hashed and
compared against `kExpectedDigest`
(`legacy/include/recovery.hpp`). Mismatch aborts the boot. No digest,
or fewer than four words: assembly still runs for inspection, nothing is
verified, the boot continues. That asymmetry is deliberate - manifests
without a recovery section have been normal since 0.7, and a runtime
that refuses to boot because a *diagnostic* input is missing would be
unusable.

### Why the order matters twice over

The order is load-bearing in two separate ways:

1. **Assembly.** Decoded words are concatenated in pipeline order. A
   different concatenation is a different key and hashes to a different
   digest.
2. **Key parity.** `seed_byte(stage, index)` folds the stage index into
   the byte selection. Decode `seal` bytes with the `rebuild` index and
   you get garbage, even with the right seed.

Tracker REC-14 exists because the port's assembly-order array was
reconstructed from memory and has never been cross-checked against the
pipeline table in `legacy/core/runtime.cpp` by anything automated. The
C++ table (and this page) state the order as:
`rebuild, recovery, seal, verify` - which is also the enum order in
`recovery.hpp`. If you find a third claim somewhere in the tree, it is
either stale or the port's unverified array; treat it accordingly.

## Boot failure diagnostics

Every failure appends a line to the diagnostics buffer, prefixed with the
stage name:

```
link: 'core.linker' requires unprovided symbol 'manifest.read'
recovery: assembled key digest <hex> does not match recorded digest
```

The port's diagnostics are typed (`{file, line, col, message, severity}`)
instead of flat strings; the *phrases* above are still what you grep for.

## Shutdown

Reverse registration order (dependents stop before providers). The C++
`Runtime::shutdown()` resets stage markers only - the module table stays
so post-mortem diagnostics still resolve. The port mirrors this: `boot()`
can be called again after `shutdown()` on the handle, but `linkOrder()`
has already locked the registry underneath, which is a known rough edge
(not filed; if you hit it, you are the first).

## Timing

Recovery runs *after* link because the graph must be fully resolved
before anything assembles state, and *before* start because no module
should observe a start hook in a runtime whose key failed verification.
The 0.5.x binaries enforce this ordering; the port's `initializeRuntime()`
deliberately does not run recovery at all yet (D-320 is a symptom of
that gap, not the whole of it).

---

**See also:** [contents](../README.md) · [Architecture](architecture.md) · [Module registry](module-registry.md) · [Symbols and recovery](../api/symbols-and-recovery.md)
