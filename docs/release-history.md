# Release history

All dates are tag dates. "Field build" means a build cut for deployment,
not for publication.

| version   | date       | kind        | notes |
|-----------|------------|-------------|-------|
| 0.1.0     | 2018-05-21 | prototype   | first tagged runtime-v1 build; manifest array order = boot order |
| 0.2.0     | 2019-08-30 | prototype   | parser experiment tag; expression evaluation for `when:` clauses |
| 0.3.1     | 2019-11-02 | field build | first C++ field build; source snapshot in `releases/artifacts/` |
| 0.4.0     | 2020-06-18 | field build | registry + architecture abstraction; first build with cycle detection |
| 0.5.0     | 2020-10-09 | field build | recovery pipeline; recorded digest for the stage-word key |
| 0.5.1     | 2021-03-12 | field build | manifest audit fix; a seal word was copied into the wrong stage |
| 0.5.2     | 2021-05-04 | patch       | docs export; ABI table refresh (mips32.be endianness) |

## Notes on 0.5.x

- 0.5.0 is the build the recovery digest was recorded against. Keys
  assembled from any 0.5.x manifest must match it.
- 0.5.1's audit found exactly the failure mode `seed_byte()` was
  designed to surface: a stage word that decoded to garbage because it
  had been moved between stages.
- After 0.5.2 the C++ line went into maintenance. No feature releases
  since; the next version number (0.6.0) is reserved for the parser
  format bump and has not been cut.
