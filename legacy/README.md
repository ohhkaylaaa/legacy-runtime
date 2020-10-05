# legacy/ — original C++ implementation

This directory holds the original runtime. It started as a single header
plus one translation unit (`runtime.h` / `runtime.cpp`) and has grown
exactly once so far — see below.

## Layout

| path                   | contents                                             |
|------------------------|------------------------------------------------------|
| `include/runtime.h`    | module records, boot stages, diagnostics             |
| `include/registry.hpp` | module registry + dependency resolution (Jan 2020)   |
| `include/architecture.hpp` | target profiles, ABI, legacy key mapping (Jun 2020) |
| `core/runtime.cpp`     | boot loop: load → validate → link → start            |
| `core/registry.cpp`    | registry implementation, cycle detection             |
| `core/architecture.cpp`| profile table, namespace mapping                    |
| `tests/`               | assert-based tests, run by `make test`               |

## Building

```
cd legacy
make test
```

Requires a C++11 compiler. Last exercised on g++ 9.

## Notes

Modules are registered manually by the caller, in boot order. There is no
manifest loader in this tree yet — the parser experiment in
`experiments/parser/` is supposed to produce the records that eventually
get fed to `ModuleRegistry::register_module`.

The registry resolves requirements against module ids *and* provided
symbols, computes a dependencies-first boot order, and rejects cycles.
Runtime 0.3 behavior (requirements matched against `provides` only, no
cycle detection) lives on in the `Runtime` class for compatibility; new
code goes through the registry.

Since October 2020 the boot also runs a **recovery pipeline** between
link and start: four stage words (rebuild → recovery → seal → verify) are
decoded with `restore_symbol()` and checked against a recorded digest.
The constants and the decoding rule live in `include/recovery.hpp` and
`core/architecture.cpp`; the pipeline order lives in `core/runtime.cpp`.
Anything that touches recovery should start from those three places.
