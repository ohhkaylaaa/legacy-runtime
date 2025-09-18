# Release history

All dates are tag dates. "Field build" means a build cut for deployment,
not for publication. Releases after 0.5.2 are port-side versioning: no
field build has shipped since 2021.

| version    | date       | kind         | notes |
|------------|------------|--------------|-------|
| 0.1.0      | 2018-05-21 | prototype    | first tagged runtime-v1 build; manifest array order = boot order |
| 0.2.0      | 2019-08-30 | prototype    | parser experiment tag; expression evaluation for `when:` clauses |
| 0.3.1      | 2019-11-02 | field build  | first C++ field build; source snapshot in `releases/artifacts/` |
| 0.4.0      | 2020-06-18 | field build  | registry + architecture abstraction; cycle detection; legacy id migration |
| 0.5.0      | 2020-10-09 | field build  | recovery pipeline; `kExpectedDigest` recorded against this build |
| 0.5.1      | 2021-03-12 | field build  | manifest audit: a seal word had been copied into the wrong stage |
| 0.5.2      | 2021-05-04 | patch        | ABI table refresh (mips32.be endianness); last field build |
| 0.6.0      | 2022-09-15 | port         | parser format bump + TS parser/registry ports; `.lrm` accepted by the port |
| 0.7.0      | 2023-01-20 | port         | compatibility layer scaffold; migration doc draft |
| 0.8.0      | 2023-09-28 | port         | stage-word custody move after the rotation incident |
| 0.8.1      | 2024-06-14 | patch        | recovery status + symbol audit reports; no code fixes |
| 0.9.0-rc.1 | 2024-11-15 | port, unreleased | recovery module + init wiring; manual second edition |

## Notes on 0.5.x

- 0.5.0 is the build the recovery digest was recorded against. Keys
  assembled from any 0.5.x manifest must match `kExpectedDigest` in
  `legacy/include/recovery.hpp`.
- 0.5.1's audit found exactly the failure mode `seed_byte()` was
  designed to surface: a stage word that decoded to garbage because it
  had been moved between stages.
- After 0.5.2 the C++ line went into maintenance. Field builds continue
  to be cut from it internally when a hotfix is needed; none have been.

## Notes on the port releases

- 0.6.0 is the first release whose version number the migration doc
  reserved in advance ("0.6.0 is for the parser format bump").
- Port releases are tags over `restoration/` state, not shippable
  artifacts. Nothing after 0.5.2 has produced a runnable system: the
  typecheck has failed continuously since 2023-01 (six errors as of
  0.9.0-rc.1, see [known-issues.md](known-issues.md)).
- 0.9.0-rc.1 is the last tag. The tree was archived in September 2025;
  no rc.2 was cut and none is planned. The source package under
  `releases/artifacts/` was assembled from this tree on 2025-05-27 - four
  months after the tag, which is what "we should ship a snapshot" looks
  like when nobody schedules it.

---

**See also:** [contents](README.md) · [Historical background](history.md) · [Downloads](downloads.md)
