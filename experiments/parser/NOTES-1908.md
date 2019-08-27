# parser follow-up notes - August 2019

Written while adding `expressions.js`. Assumes you have read
`experiments/parser/README.md`.

## Decisions taken while writing the evaluator

1. **Glob semantics for `~=`.** Only `*`, anchored at both ends. No `?`, no
   character classes - `target ~= "x86_64.*"` is the pattern everything
   actually uses and a real glob library felt like overkill for one
   operator. If we ever need `arm?`, the operator changes meaning and every
   existing manifest has to be audited. Flagged as a compatibility hazard.

2. **Missing identifiers make a rule inactive, not fatal.** `applies()`
   swallows `EvalError` and returns false. Rationale: a manifest written
   for the full profile should still boot on a stripped-down target.
   Counter-argument (unresolved): a typo in a flag name then silently
   disables a module and nobody notices until the module is missing at
   runtime. The eventual C++ port takes the opposite position - unknown
   identifiers are a hard error there, and the two behaviors have never
   been reconciled. Carried forward as an open issue.

3. **Coercion.** `==` compares stringified values as a fallback so
   `version == "1.4.0"` works when the profile stores versions as strings
   and manifests quote them anyway. Numbers compare numerically through
   `asNumber`, which maps NaN to 0. Ugly, but it matches how the three
   existing profiles are populated.

4. **No short-circuit diagnostics.** `&&` and `||` always evaluate both
   sides in the AST walk? No - they short-circuit like JS, but the
   `evaluateBinary` path evaluates both operands *before* switching on the
   operator for everything except the two logical operators, which are
   handled first. Keep it that way; moving the logical cases below the
   `const left/right` bindings breaks short-circuiting and took twenty
   minutes to find last time.

## What is still missing

- No constant folding. The same expression is re-evaluated per module per
  boot. Fine at current scale (tens of modules), probably not fine at
  hundreds.
- No type checking against the profile schema. `strict` mode in the
  manifest is about unknown *fields*, not unknown identifiers.
- `expressions.js` has no tests. It has one manual test:
  `node -e "console.log(require('./expressions').applies(...))"` copied
  from this file whenever something changes.
