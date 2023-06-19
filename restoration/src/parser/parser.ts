/**
 * Manifest parser - TypeScript port of experiments/parser/parser.js.
 *
 * Structure is the same recursive descent with field-level error recovery;
 * what changed:
 *   - diagnostics are typed and carry severity (the JS version had a
 *     single flat list and no severity);
 *   - newlines are not tokens; the lexer drops them and fields terminate
 *     at ';' like the grammar says (the JS parser filtered them after
 *     lexing, which made error positions drift by one line on files with
 *     blank lines - port fixes it, see D-117);
 *   - expression nodes are a discriminated union, so the evaluator in
 *     internal/ can exhaustiveness-check instead of throwing on unknown
 *     node types.
 *
 * Deliberately *not* ported: `parseVersionValue()`'s inline-version path
 * survived, but rule-body evaluation never belonged to the parser and
 * stays in whoever evaluates `when:` clauses.
 */

import { Lexer, LexError } from "./tokens";
import {
  BinaryOp,
  Diagnostic,
  Expression,
  ManifestNode,
  ModuleNode,
  ParseResult,
  RuleNode,
  Token,
  TokenKind,
} from "./types";

const FIELD_NAMES: ReadonlySet<string> = new Set([
  "entry",
  "version",
  "provides",
  "requires",
  "when",
  "flags",
  "note",
]);

const COMPARISON_OPS: ReadonlySet<string> = new Set([
  "==",
  "!=",
  "~=",
  ">",
  "<",
  ">=",
  "<=",
]);

function describe(tok: Token): string {
  if (tok.kind === TokenKind.Eof) return "end of input";
  if (tok.kind === TokenKind.String) return `string ${JSON.stringify(tok.value)}`;
  return `${tok.kind} ${JSON.stringify(tok.value)}`;
}

class Parser {
  private index = 0;
  /** Read by parse() to merge with lexer diagnostics. */
  readonly diagnostics: Diagnostic[] = [];

  constructor(
    private readonly tokens: Token[],
    private readonly file: string
  ) {}

  private current(): Token {
    return this.tokens[this.index];
  }

  private at(kind: TokenKind): boolean {
    return this.current().kind === kind;
  }

  private atKeyword(word: string): boolean {
    const tok = this.current();
    return tok.kind === TokenKind.Ident && tok.value === word;
  }

  private advance(): Token {
    return this.tokens[this.index++];
  }

  private expect(kind: TokenKind, what: string): Token | null {
    if (!this.at(kind)) {
      this.fail(`expected ${what}, found ${describe(this.current())}`);
      return null;
    }
    return this.advance();
  }

  private fail(message: string): void {
    const tok = this.current();
    this.diagnostics.push({
      file: this.file,
      line: tok.line,
      col: tok.col,
      message,
      severity: "error",
    });
  }

  private warn(message: string): void {
    const tok = this.current();
    this.diagnostics.push({
      file: this.file,
      line: tok.line,
      col: tok.col,
      message,
      severity: "warning",
    });
  }

  /** Skip to a synchronisation point (';' or a brace boundary). */
  private recover(stopAtBrace: boolean): void {
    let depth = 0;
    for (;;) {
      const tok = this.current();
      if (tok.kind === TokenKind.Eof) return;
      if (tok.kind === TokenKind.Semi && depth === 0) {
        this.advance();
        return;
      }
      if (tok.kind === TokenKind.LBrace) depth += 1;
      if (tok.kind === TokenKind.RBrace) {
        if (depth === 0) {
          if (stopAtBrace) this.advance();
          return;
        }
        depth -= 1;
      }
      this.advance();
    }
  }

  parseManifest(): ManifestNode {
    const node: ManifestNode = {
      type: "Manifest",
      schema: null,
      targets: [],
      strict: false,
      modules: [],
      rules: [],
    };

    while (!this.at(TokenKind.Eof)) {
      const tok = this.current();
      if (tok.kind !== TokenKind.Ident) {
        this.fail(`expected directive or module, found ${describe(tok)}`);
        this.recover(false);
        continue;
      }
      switch (tok.value) {
        case "schema":
          this.parseSchema(node);
          break;
        case "target":
          this.parseTarget(node);
          break;
        case "strict":
          this.parseStrict(node);
          break;
        case "module":
          node.modules.push(this.parseModule());
          break;
        case "rule":
          node.rules.push(this.parseRule());
          break;
        default:
          this.fail(`unknown top-level construct "${tok.value}"`);
          this.recover(false);
      }
    }
    return node;
  }

  private parseSchema(node: ManifestNode): void {
    this.advance();
    this.expect(TokenKind.Colon, '":" after schema');
    const value = this.expect(TokenKind.String, "schema string");
    if (value) node.schema = value.value;
    this.expect(TokenKind.Semi, '";" after schema');
  }

  private parseTarget(node: ManifestNode): void {
    this.advance();
    this.expect(TokenKind.Colon, '":" after target');
    if (this.at(TokenKind.LBracket)) {
      this.advance();
      while (!this.at(TokenKind.RBracket) && !this.at(TokenKind.Eof)) {
        const ident = this.expect(TokenKind.Ident, "target name");
        if (ident) node.targets.push(ident.value);
        if (this.at(TokenKind.Comma)) this.advance();
        else break;
      }
      this.expect(TokenKind.RBracket, '"]" closing target list');
    } else {
      const ident = this.expect(TokenKind.Ident, "target name");
      if (ident) node.targets.push(ident.value);
    }
    this.expect(TokenKind.Semi, '";" after target');
  }

  private parseStrict(node: ManifestNode): void {
    this.advance();
    this.expect(TokenKind.Colon, '":" after strict');
    if (this.atKeyword("true") || this.atKeyword("false")) {
      node.strict = this.advance().value === "true";
    } else {
      this.fail("strict must be true or false");
      this.recover(false);
      return;
    }
    this.expect(TokenKind.Semi, '";" after strict');
  }

  private parseModule(): ModuleNode {
    const start = this.advance(); // 'module'
    const name = this.expect(TokenKind.Ident, "module id");
    const node: ModuleNode = {
      type: "Module",
      id: name ? name.value : "<error>",
      line: start.line,
      fields: {},
    };

    // optional inline version: module foo 1.2.0 { ... }
    if (this.at(TokenKind.Number)) {
      node.fields.version = this.advance().value;
    }

    if (!this.expect(TokenKind.LBrace, '"{" to open module body')) {
      this.recover(false);
      return node;
    }

    while (!this.at(TokenKind.RBrace) && !this.at(TokenKind.Eof)) {
      const key = this.current();
      if (key.kind !== TokenKind.Ident || !FIELD_NAMES.has(key.value)) {
        this.fail(`unknown field ${describe(key)} in module "${node.id}"`);
        this.recover(true);
        continue;
      }
      this.advance();
      this.expect(TokenKind.Colon, `":" after field "${key.value}"`);
      this.assignField(node, key.value);
      if (this.at(TokenKind.Semi)) this.advance();
      else if (!this.at(TokenKind.RBrace)) {
        this.fail(`expected ";" after field "${key.value}"`);
      }
    }
    this.expect(TokenKind.RBrace, `"}" closing module "${node.id}"`);
    return node;
  }

  private assignField(node: ModuleNode, name: string): void {
    switch (name) {
      case "entry":
      case "note": {
        const str = this.expect(TokenKind.String, `${name} string`);
        if (str) {
          if (name === "entry") node.fields.entry = str.value;
          else node.fields.note = str.value;
        }
        return;
      }
      case "version": {
        const v = this.at(TokenKind.Number)
          ? this.advance().value
          : (this.expect(TokenKind.Ident, "version")?.value ?? null);
        if (v !== null) node.fields.version = v;
        return;
      }
      case "provides":
        node.fields.provides = this.parseStringList();
        return;
      case "requires":
        node.fields.requires = this.parseStringList();
        return;
      case "flags":
        node.fields.flags = this.parseStringList();
        return;
      case "when":
        node.fields.when = this.parseExpression();
        return;
      default:
        return;
    }
  }

  private parseStringList(): string[] {
    const list: string[] = [];
    if (!this.expect(TokenKind.LBracket, '"[" to open list')) return list;
    while (!this.at(TokenKind.RBracket) && !this.at(TokenKind.Eof)) {
      const str = this.expect(TokenKind.String, "list entry");
      if (str) list.push(str.value);
      if (this.at(TokenKind.Comma)) this.advance();
      else break;
    }
    this.expect(TokenKind.RBracket, '"]" closing list');
    return list;
  }

  private parseRule(): RuleNode {
    const start = this.advance(); // 'rule'
    const name = this.expect(TokenKind.Ident, "rule name");
    const node: RuleNode = {
      type: "Rule",
      name: name ? name.value : "<error>",
      line: start.line,
      when: null,
      modules: [],
    };
    if (this.atKeyword("when")) {
      this.advance();
      node.when = this.parseExpression();
    } else {
      this.fail(`rule "${node.name}" is missing a when clause`);
    }
    if (!this.expect(TokenKind.LBrace, '"{" to open rule body')) return node;
    while (!this.at(TokenKind.RBrace) && !this.at(TokenKind.Eof)) {
      if (this.atKeyword("module")) node.modules.push(this.parseModule());
      else {
        this.fail("only modules are allowed inside a rule body");
        this.recover(true);
      }
    }
    this.expect(TokenKind.RBrace, `"}" closing rule "${node.name}"`);
    return node;
  }

  /* ------------------------------------------------------------ expression */

  private parseExpression(): Expression {
    return this.parseOr();
  }

  private parseOr(): Expression {
    let left = this.parseAnd();
    while (this.atOp("||")) {
      this.advance();
      left = { type: "Binary", op: "||", left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): Expression {
    let left = this.parseNot();
    while (this.atOp("&&")) {
      this.advance();
      left = { type: "Binary", op: "&&", left, right: this.parseNot() };
    }
    return left;
  }

  private parseNot(): Expression {
    if (this.atOp("!")) {
      this.advance();
      return { type: "Unary", op: "!", operand: this.parseNot() };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): Expression {
    if (this.at(TokenKind.LParen)) {
      this.advance();
      const inner = this.parseExpression();
      this.expect(TokenKind.RParen, '")"');
      return inner;
    }
    if (this.atKeyword("true") || this.atKeyword("false")) {
      return { type: "Bool", value: this.advance().value === "true" };
    }
    const left = this.parseOperand();
    const op = this.current();
    if (op.kind === TokenKind.Op && COMPARISON_OPS.has(op.value)) {
      this.advance();
      return {
        type: "Binary",
        op: op.value as BinaryOp,
        left,
        right: this.parseOperand(),
      };
    }
    return left;
  }

  private parseOperand(): Expression {
    if (this.at(TokenKind.String)) {
      return { type: "Str", value: this.advance().value };
    }
    if (this.at(TokenKind.Number)) {
      return { type: "Num", value: Number(this.advance().value) };
    }
    if (this.at(TokenKind.Ident)) {
      const name = this.advance().value;
      if (name === "true" || name === "false") {
        return { type: "Bool", value: name === "true" };
      }
      return { type: "Ident", name };
    }
    this.fail(`expected operand, found ${describe(this.current())}`);
    return { type: "Ident", name: "<error>" };
  }

  private atOp(op: string): boolean {
    const tok = this.current();
    return tok.kind === TokenKind.Op && tok.value === op;
  }
}

export function parse(source: string, file = "<memory>"): ParseResult {
  try {
    const { tokens, diagnostics } = new Lexer(source, file).run();
    const parser = new Parser(tokens, file);
    const ast = parser.parseManifest();
    return { ast, diagnostics: [...diagnostics, ...parser.diagnostics] };
  } catch (err) {
    if (err instanceof LexError) {
      const diagnostic: Diagnostic = {
        file: err.file,
        line: err.line,
        col: err.col,
        message: err.message.replace(`${err.file}:${err.line}:${err.col}: `, ""),
        severity: "error",
      };
      return {
        ast: {
          type: "Manifest",
          schema: null,
          targets: [],
          strict: false,
          modules: [],
          rules: [],
        },
        diagnostics: [diagnostic],
      };
    }
    throw err;
  }
}

/** Convenience: parse and throw on the first error diagnostic. */
export function parseOrThrow(source: string, file = "<memory>"): ManifestNode {
  const result = parse(source, file);
  const first = result.diagnostics.find((d) => d.severity === "error");
  if (first) {
    throw new Error(`${first.file}:${first.line}:${first.col}: ${first.message}`);
  }
  return result.ast;
}
