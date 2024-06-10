# Symbol audit — June 2024

**Filed:** 2024-06-10 · **Scope:** `compatibility/symbols.ts` and the
symbol-bearing parts of the legacy tree · **Requested by:** the D-310
word-representation decision (see `port-status-2023-01.md`)

## Summary

- 412 symbols in the last field-build export (0.5.2), 388 of which the
  port's demangler handles correctly (94.2%). The 24 misses are all
  vendor-prefixed or templated - expected, D-311 is not a regression.
- Word representation is **still undecided**. This audit does not
  resolve it; it narrows the options (below).
- KI-3 re-verified against the C++ table: the port's `armv6.linux`
  `wordSize: 8` row is wrong (C++ says 4), `pointerAlign` is right.
  The 2023-Q1 compatibility report claimed KI-3 was "verified as FIXED
  in the C++ tree" - true - and implied the port row was pending. It is
  still pending. No behavior depends on it today.

## Demangler coverage by pattern

| pattern | count | handled | notes |
|---------|-------|---------|-------|
| `_ZN...E` single-level nested | 297 | yes | the port's main path |
| `_ZN...E` two-level nested | 31 | yes* | *works by accident of the length-prefix loop; not covered by tests |
| `_Z<len>...` top-level | 44 | yes | length-prefix parse added 2023-06 |
| `_ZSt...`/`_ZTV...`/`_ZGV...` vendor | 24 | no | pass through unchanged (D-311) |
| plain C names | 16 | n/a | returned as-is |

## Word representation options (D-310), with numbers from this audit

1. `Uint8Array` - matches `parseStageWord()` output; 412/412 records
   round-trip through the dump format we actually have (JSON arrays of
   numbers, converted on load).
2. `number[]` - zero conversion cost at load, but every decode site
   needs a bounds story and `decodeFragment()` already takes
   `readonly number[]`.
3. structured `ArchWord { bytes: number[]; stage: StageName }` - the
   pre-migration header had a struct with *something* like this; the
   audit could not recover its field list from the binaries we keep.

Recommendation (non-binding): option 2 for `SymbolRecord.word`, with
`Uint8Array` accepted at the API boundary via `parseStageWord()`. The
audit's 412 records were regenerated under that assumption and the
resulting JSON is unchanged either way.

## Sample records (first five from the 0.5.2 export)

```
_ZN4core7manifestEv        core::manifest()          stage=--  word=--
_ZN4core4archE8detectEv    core::arch::detect()      stage=--  word=--
_ZN3io3vfsE4openEv         io::vfs::open()           stage=--  word=--
_ZN5compat6symbolsE6lookupEv compat::symbols::lookup() stage=-- word=--
_ZZ14run_recoveryEvE5words (lambda)                  stage=--  word=--
```

`stage` and `word` are `--` in the export because the field-build export
format never carried them: stage words were never symbols. The columns
exist in the audit template for historical reasons and are always empty.
(Do not read anything into their absence - see the recovery custody
table in `recovery-status-2024-06.md` for where the words actually are.)

## Follow-ups

- [ ] D-310 decision needed; options 1-3 above.
- [ ] KI-3: correct the `armv6.linux` row (one number) - still not done,
      still harmless, still wrong.
- [ ] Add two-level nested names to the demangler test list while the
      accident still works.
