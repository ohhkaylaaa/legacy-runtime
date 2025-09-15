# Contributing

This repository is archived. Pull requests, issues, and offers to "finish
the port" are not accepted - the tree froze in September 2025 with its
defects intact, and finishing it would mean changing what it documents.

If you forked it before the archive and want to keep working:

- Read `docs/known-issues.md` first. Every open defect there is open on
  purpose or open through neglect; both kinds will surprise you less if
  you know about them.
- The C++ tree (`legacy/`) is frozen since 2021 and ships the truth. Where
  the TypeScript port disagrees with it, the port is wrong - file the
  discrepancy in your fork, not here.
- `npm run typecheck` failing with six errors is the correct state of this
  tree. If you see a different number, you changed something.

## If you found this tree cold

There is nothing to build that ships. The honest artifacts are:

- `releases/artifacts/` - frozen packages, checksums in `docs/downloads.md`
- `docs/` - the manual, including its disagreements with itself
- the commit log - seven years of "this is fine" followed by "this is
  documented as not fine"

Verify the artifacts with:

```
powershell -ExecutionPolicy Bypass -File scripts\verify-artifacts.ps1
```

## Style, for the sake of archaeology

The two halves of this tree follow different conventions on purpose: the
C++ era used `k`-prefixed constants and 4-space everything; the port uses
camelCase, `readonly` arrays, and JSDoc blocks that argue with the code.
Do not normalize either. The friction is the record.
