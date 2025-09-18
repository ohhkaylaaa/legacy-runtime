# Downloads

Published files under `releases/artifacts/`. Verify before you trust one:

```powershell
Get-FileHash -Algorithm SHA256 <file>   # compare against the table below
```

| file | bytes | sha256 |
|------|------:|--------|
| [`artifact-0x3cI0-n8It7s-3dde9.zip`](../releases/artifacts/artifact-0x3cI0-n8It7s-3dde9.zip) | 63281 | `11e118a44d674810538bafc42c33c0d9115ff29b02647f6a70d8ec4240d3a994` |
| [`legacy-runtime-src-0.3.1-20191102.zip`](../releases/artifacts/legacy-runtime-src-0.3.1-20191102.zip) | 6015 | `e05749ec386f1df8f2fde533694a3244820d6f173300965d7c5f9c1598034906` |
| [`legacy-runtime-docs-export-20210315.zip`](../releases/artifacts/legacy-runtime-docs-export-20210315.zip) | 5570 | `9e7838c7cdc1d4984e16c3636f66f7e68ca87ab73fc85eff3d81a8d088037e7a` |
| [`compatibility-report-2023-03.txt`](../releases/artifacts/compatibility-report-2023-03.txt) | 4986 | `0706491d8a3b18fe9ec9a9c956044d8ed35e09d87c9955698995a80fd4b958b3` |
| [`symbols-legacy-export-2024-09.sym`](../releases/artifacts/symbols-legacy-export-2024-09.sym) | 6954 | `08f4f96bbf28b107ff124297819be92d483ca6c4bb00d52ac435ef921c082f38` |

## About `artifact-0x3cI0-n8It7s-3dde9.zip` (0.9.0-rc.1)

The full source package: `restoration/` (TypeScript), `legacy/` (C++), the
early `experiments/` sources, `manifest.json` (sha256 per file), and
`recovery-log.txt`.

- Unpack it anywhere; entry paths use forward slashes, so any unzip tool
  will do (`Expand-Archive`, `unzip`, `tar -xf`, 7-Zip).
- After unpacking, `recovery-log.txt` sits next to `manifest.json`.
  The log carries the per-stage integrity digests recorded at packaging
  time; it is deliberately **not** in this repository (see
  `restoration/reports/fragment-relocation-2023-09.md`, custody table).
- `manifest.json` can be re-checked against the unpacked tree with
  `scripts/verify-artifacts.ps1` (it also cross-checks the log's
  assembled-key digest against `legacy/include/recovery.hpp`).

```powershell
# full artifact check, from the repo root
powershell -ExecutionPolicy Bypass -File scripts\verify-artifacts.ps1
```

## Note on the older artifacts

Their hashes were recorded here retroactively when this page was written
(the rc.1 cut, 2025-05-27). The files themselves are unchanged since the
commits that added them - artifacts are immutable, so any hash mismatch
against this table means the file was replaced and should be re-fetched
from the tagged tree that first shipped it.

---

**See also:** [contents](README.md) · [Overview](overview.md) · [releases/README](../releases/README.md)
