# experiments/parser

Grammar and parser experiments for the runtime manifest format. Started
February 2019, after it became clear that hand-rolled `JSON.parse` in the
prototype could not express conditional includes or computed targets.

## Status

Active experiment. The grammar in `grammar.ebnf` is the closest thing to a
spec we have; `parser.js` implements it with error recovery so a bad
manifest reports every problem instead of dying at the first one.

Not wired into any runtime. `experiments/runtime-v1/` still uses
`JSON.parse` and will keep doing so until the grammar stops moving.

## Files

| file            | purpose                                                   |
|-----------------|-----------------------------------------------------------|
| `grammar.ebnf`  | manifest grammar (normative when it disagrees with code)   |
| `tokens.js`     | lexer: identifiers, strings, numbers, brackets, comments   |
| `parser.js`     | recursive-descent parser, produces a plain AST             |
| `expressions.js`| value expressions for `when:` conditions (added Aug 2019)  |
| `NOTES-1908.md` | follow-up notes from the expression work                   |

## Grammar sketch

```
manifest   = { directive | module | rule } .
module     = "module" ident [ version ] "{" { field } "}" .
field      = ident [ ":" value ] [ ";" ] .
value      = string | number | list | object | expression .
```

Full grammar: [`grammar.ebnf`](grammar.ebnf).

## Running the tests

There is no test runner. Feed it a manifest and read stderr:

```
node experiments/parser/parser.js path/to/manifest.lrm
```

Exit code 0 means the AST was printed to stdout; exit 1 means diagnostics
were printed, one per line, `line:col: message`.
