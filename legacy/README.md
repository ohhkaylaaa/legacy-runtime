# legacy/ — original C++ implementation

This directory holds the original runtime. It started as a single header
plus one translation unit (`runtime.h` / `runtime.cpp`) and has grown
exactly once so far — see below.

## Layout

| path                | contents                                             |
|---------------------|------------------------------------------------------|
| `include/runtime.h` | module records, boot stages, diagnostics             |
| `core/runtime.cpp`  | boot loop: load → validate → link → start            |
| `tests/`            | assert-based tests, run by `make test`               |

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
get fed to `Runtime::register_module`.

Requirements are matched against `provides` strings only. Requiring a
module by id is not possible here; it is the main thing the registry work
is supposed to fix.
