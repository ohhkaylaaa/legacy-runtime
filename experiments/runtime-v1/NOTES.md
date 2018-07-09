# runtime-v1 notes (2018)

Loose notes kept during the prototype period. Answered or not, these are
kept for reference because the same questions keep coming back.

## Open questions as of July 2018

1. **Boot order.** Manifest array order works for three modules and falls
   apart at ten. We need topological ordering off `requires[]`, but the
   prototype manifest has no way to express optional dependencies. Nothing
   to do about it in this prototype - noted for whatever comes next.

2. **Stage set.** `load -> validate -> link -> start` is too coarse. At
   some point the runtime will need work between link and start (loading
   state, fixing up anything the linker could not resolve statically).
   No representation for that exists here.

3. **Failure handling.** `dispatch()` returns a log but nothing reads it.
   A failed module currently leaves the table half-marked and the process
   exits 0. Needs a real policy before anyone builds on top of this.

4. **Manifest schema.** `schema: legacy-runtime.manifest/v1` was never
   formalized. The parser experiment in `experiments/parser/` was supposed
   to write the grammar down; it drifted into its own format instead.

## Decisions taken in the prototype (expect to revisit)

- "version is optional" (`prototype.js`) - fine for now, but anything
  that ships modules will eventually want it mandatory.
- "boot order is array order" (`manifest-prototype.json`) - convenient,
  wrong at scale.
- "no global dispatch table" (`lifecycle.js` header) - keeps the
  prototype small, but per-module hook storage will not survive contact
  with dynamically registered modules.

## Things worth keeping

The dispatch log shape (`{stage, id, status, error?}`) is small, greppable,
and enough to reconstruct a failed boot. Whatever replaces this prototype
should keep something like it.
