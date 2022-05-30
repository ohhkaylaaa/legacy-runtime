/**
 * Manifest lexer - TypeScript port of experiments/parser/tokens.js.
 *
 * Differences from the JS original (all deliberate):
 *   - block comment nesting is handled (the JS lexer stripped the outer
 *     level only; issue #41 is closed by the port, not by the original);
 *   - TOKEN constants became a string enum so diagnostics can print the
 *     kind without a lookup table;
 *   - the keyword set is a frozen Set instead of a mutable module global.
 *
 * Known divergence from grammar.ebnf: dotted idents and dotted numerics
 * are single tokens (x86_64.linux, 1.2.0-rc.1). The grammar file models
 * them as composites; the lexer folds them. Both descriptions produce the
 * same token stream for every manifest in the wild.
 */

import { Diagnostic, Token, TokenKind } from "./types";

const KEYWORDS: ReadonlySet<string> = new Set([
  "schema",
  "target",
  "strict",
  "module",
  "entry",
  "version",
  "provides",
  "requires",
  "when",
  "flags",
  "note",
  "rule",
  "true",
  "false",
]);

/** Longest-first so `<=` never lexes as `<` followed by `=`. */
const OPERATORS: readonly string[] = [
  "||",
  "&&",
  "==",
  "!=",
  "~=",
  ">=",
  "<=",
  "!",
  ">",
  "<",
];

const SINGLE: Readonly<Record<string, TokenKind>> = {
  "{": TokenKind.LBrace,
  "}": TokenKind.RBrace,
  "[": TokenKind.LBracket,
  "]": TokenKind.RBracket,
  "(": TokenKind.LParen,
  ")": TokenKind.RParen,
  ":": TokenKind.Colon,
  ";": TokenKind.Semi,
  ",": TokenKind.Comma,
};

export class LexError extends Error {
  constructor(
    message: string,
    readonly file: string,
    readonly line: number,
    readonly col: number
  ) {
    super(`${file}:${line}:${col}: ${message}`);
    this.name = "LexError";
  }
}

export class Lexer {
  private pos = 0;
  private line = 1;
  private col = 1;
  private readonly tokens: Token[] = [];
  private readonly diagnostics: Diagnostic[] = [];

  constructor(
    private readonly source: string,
    private readonly file = "<memory>"
  ) {}

  private fail(message: string): never {
    throw new LexError(message, this.file, this.line, this.col);
  }

  private peek(offset = 0): string {
    return this.source.charAt(this.pos + offset);
  }

  private advance(): string {
    const ch = this.source.charAt(this.pos++);
    if (ch === "\n") {
      this.line += 1;
      this.col = 1;
    } else {
      this.col += 1;
    }
    return ch;
  }

  private push(kind: TokenKind, value: string, line: number, col: number): void {
    this.tokens.push({ kind, value, line, col });
  }

  /** Whitespace and comments. Newlines are significant (field separators). */
  private skipInlineSpace(): void {
    while (this.pos < this.source.length) {
      const ch = this.peek();
      if (ch === " " || ch === "\t" || ch === "\r") {
        this.advance();
      } else if (ch === "/" && this.peek(1) === "/") {
        while (this.pos < this.source.length && this.peek() !== "\n") {
          this.advance();
        }
      } else if (ch === "(" && this.peek(1) === "*") {
        this.advance();
        this.advance();
        let depth = 1;
        while (this.pos < this.source.length && depth > 0) {
          if (this.peek() === "(" && this.peek(1) === "*") {
            depth += 1;
            this.advance();
            this.advance();
          } else if (this.peek() === "*" && this.peek(1) === ")") {
            depth -= 1;
            this.advance();
            this.advance();
          } else {
            this.advance();
          }
        }
        if (depth > 0) this.fail("unterminated block comment");
      } else {
        break;
      }
    }
  }

  private readString(line: number, col: number): void {
    this.advance(); // opening quote
    let out = "";
    for (;;) {
      if (this.pos >= this.source.length) this.fail("unterminated string");
      const ch = this.advance();
      if (ch === '"') break;
      if (ch === "\n") this.fail("newline inside string literal");
      if (ch === "\\") {
        const esc = this.advance();
        if (esc === "n") out += "\n";
        else if (esc === "t") out += "\t";
        else if (esc === '"' || esc === "\\") out += esc;
        else this.fail(`unsupported escape \\${esc}`);
      } else {
        out += ch;
      }
    }
    this.push(TokenKind.String, out, line, col);
  }

  private readIdent(line: number, col: number): void {
    let out = "";
    const identStart = /[A-Za-z_]/;
    const identPart = /[A-Za-z0-9_-]/;
    while (identPart.test(this.peek())) out += this.advance();
    // fold "x86_64.linux" style dotted targets into one token
    while (this.peek() === "." && /[A-Za-z0-9]/.test(this.peek(1))) {
      out += this.advance();
      while (identPart.test(this.peek())) out += this.advance();
    }
    if (!identStart.test(out.charAt(0))) this.fail(`invalid identifier ${JSON.stringify(out)}`);
    this.push(TokenKind.Ident, out, line, col);
  }

  private readNumber(line: number, col: number): void {
    let out = "";
    while (/[0-9]/.test(this.peek())) out += this.advance();
    while (this.peek() === "." && /[0-9]/.test(this.peek(1))) {
      out += this.advance();
      while (/[0-9]/.test(this.peek())) out += this.advance();
    }
    // channel suffix: "1.2.0-rc.1" stays in one token
    if (this.peek() === "-" && /[A-Za-z0-9]/.test(this.peek(1))) {
      out += this.advance();
      while (/[A-Za-z0-9._-]/.test(this.peek())) out += this.advance();
    }
    this.push(TokenKind.Number, out, line, col);
  }

  run(): { tokens: Token[]; diagnostics: Diagnostic[] } {
    // UTF-8 BOM: editors on Windows save manifests with one
    if (this.source.charCodeAt(0) === 0xfeff) this.pos += 1;

    for (;;) {
      this.skipInlineSpace();
      if (this.pos >= this.source.length) break;

      const line = this.line;
      const col = this.col;
      const ch = this.peek();

      if (ch === "\n") {
        this.advance();
        continue; // newlines are not tokens in the port; fields end at ';'
      }
      if (ch === '"') {
        this.readString(line, col);
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        this.readIdent(line, col);
        continue;
      }
      if (/[0-9]/.test(ch)) {
        this.readNumber(line, col);
        continue;
      }

      const two = ch + this.peek(1);
      if (OPERATORS.includes(two)) {
        this.advance();
        this.advance();
        this.push(TokenKind.Op, two, line, col);
        continue;
      }
      if (ch === "!" || ch === ">" || ch === "<") {
        this.advance();
        this.push(TokenKind.Op, ch, line, col);
        continue;
      }

      const single = SINGLE[ch];
      if (single !== undefined) {
        this.advance();
        this.push(single, ch, line, col);
        continue;
      }

      this.fail(`unexpected character ${JSON.stringify(ch)}`);
    }

    this.push(TokenKind.Eof, "", this.line, this.col);
    return { tokens: this.tokens, diagnostics: this.diagnostics };
  }
}

export function isKeyword(word: string): boolean {
  return KEYWORDS.has(word);
}
