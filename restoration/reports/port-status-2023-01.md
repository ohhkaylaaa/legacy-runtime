# Port status — January 2023

Snapshot of where the TypeScript restoration stands, what is broken, and
what is deliberately broken. Filed with the compatibility layer scaffold
commit; superseded by later reports when they exist.

## Counts (and why they disagree

The migration doc (docs/migration/cpp-to-typescript.md) says three known
defects in the compatibility layer. It is wrong, or at least stale: the
layer has four (D-301..D-304), symbols.ts has three more (D-310..D-312),
and the doc was written before the layer existed. Whoever reconciles
these numbers should fix the doc, not the report.

## Defect inventory

| id | file | what | blocking? |
|----|------|------|-----------|
| D-301 | compatibility/layer.ts | `CompatHook` type never declared | yes - file does not typecheck |
| D-302 | compatibility/layer.ts | `NotImplementedError` never declared | yes - same file |
| D-303 | compatibility/layer.ts | 2 of 5 compat hooks implemented | no - throws honestly |
| D-304 | compatibility/layer.ts | `migrateModuleIds()` is identity | **yes** for pre-0.4 manifests |
| D-310 | compatibility/symbols.ts | `ArchWord` never re-declared | yes - file does not typecheck |
| D-311 | compatibility/symbols.ts | demangler handles one nesting level | no |
| D-312 | compatibility/symbols.ts | `verify` row stored but unread here | ownership question, see below |
| KI-3 | internal/constants.ts | armv6 wordSize row wrong | no - wrong answers only for armv6 |

`internal/recovery.ts` does not exist yet; when it lands it is expected
to pick up a broken constants import (migration doc §4) rather than fix
the underlying question.

## Word representation (D-310, unresolved)

`SymbolRecord.word` needs a type. Options on the table:

- `Uint8Array` - matches how `parseStageWord()` already returns bytes,
  but makes JSON round-tripping of symbol records annoying;
- `number[]` - round-trips fine, invites off-by-one at every use site;
- `ArchWord` as `{ bytes: number[]; stage: StageName }` - the
  pre-migration header had *something* like this, nobody remembers what.

Decision needed from whoever owns the symbol dump format. Until then the
file stays non-typechecking on purpose - a green typecheck that came
from deleting the field would be worse.

## Word table ownership (D-312)

`STAGE_WORD_TABLE` in symbols.ts stores rows for `recovery` and `verify`,
but the recovery path that would read them lives in
`internal/recovery.ts`, which does not exist yet. Two possible endings:

1. recovery.ts imports the table from symbols.ts (symbols.ts becomes a
   data module, demangler stays where it is);
2. rows move to recovery.ts and symbols.ts keeps only the demangler.

Option 2 was preferred in review but not acted on. The `verify` row in
particular has no reader anywhere in the tree, which is how it ended up
on the relocation list.

**Update (2023-09):** the `verify` row was relocated to the packaged
recovery log after the rotation incident; see
`reports/fragment-relocation-2023-09.md`, which closes D-312 and
answers the ownership question for that row. The `recovery` row stays
here for now.

## Next up

1. `internal/recovery.ts` - the pipeline port (needs §4 resolved first,
   or accepts a knowingly broken import).
2. `runtime/init.ts` - needs the registry and architecture layers to
   agree on constructor signatures (they do not yet).
3. Decide §6.1/§6.2 table ownership so D-304 and `resolveNamespace()`
   can be closed together.
