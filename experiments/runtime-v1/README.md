# experiments/runtime-v1

First attempt at the runtime core, written as plain JavaScript against Node 8.
Superseded by the C++ implementation in `legacy/` (2019) and later by the
TypeScript restoration in `restoration/` (2022).

## What it does

`prototype.js` reads a JSON manifest, builds a flat module table, and runs the
modules through a fixed boot sequence:

```
load -> validate -> link -> start
```

There is no dependency resolution. Module order in the manifest is boot order.
This turned out to be a mistake — see `docs/architecture/module-registry.md`
for how the registry eventually replaced it.

## Files

| file                   | purpose                                    |
|------------------------|--------------------------------------------|
| `prototype.js`         | boot loop, module table, crude diagnostics |
| `manifest-prototype.json` | sample manifest used by the boot loop   |
| `lifecycle.js`         | stage constants + hook dispatch (added Jul 2018) |
| `NOTES.md`             | open questions from the prototype period    |

## Running

```
node experiments/runtime-v1/prototype.js experiments/runtime-v1/manifest-prototype.json
```

Expected output is a module table followed by `boot: ok`. If a module fails
validation the process exits 1 and prints the offending manifest path.
