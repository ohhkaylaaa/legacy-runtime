# Legacy Runtime

> **Status:** experimental prototype — API unstable, docs incomplete.

An experimental runtime environment focused on modular execution, architecture
abstraction, and compatibility restoration.

This repository currently holds the early runtime prototype (`experiments/runtime-v1/`),
a manifest format sketch, and whatever notes were lying around when the tree was
first published. The original implementation lived in a private SVN checkout for
years before anything was moved here.

## Layout

```
experiments/runtime-v1/   first-cut runtime prototype (plain JS, node >= 8)
docs/                     manual (as it exists so far)
legacy/                   C++ implementation, imported later
```

## Running the prototype

```
node experiments/runtime-v1/prototype.js experiments/runtime-v1/manifest-prototype.json
```

The prototype boots three modules in a fixed order and prints the resulting
module table. It does not parse anything interesting yet — see
`experiments/parser/` once that lands.

## License

MIT — see [LICENSE](LICENSE).
