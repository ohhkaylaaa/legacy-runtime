/*
 * Legacy Runtime - manifest lexer.
 * experiments/parser/tokens.js - February 2019.
 *
 * Produces a flat token stream. No lookahead beyond one character:
 * every decision in parser.js can be made from the current token kind,
 * which is why `when` is a keyword and not an identifier (see KEYWORDS).
 */

'use strict';

const TOKEN = {
  IDENT: 'ident',
  STRING: 'string',
  NUMBER: 'number',
  LBRACE: '{',
  RBRACE: '}',
  LBRACKET: '[',
  RBRACKET: ']',
  LPAREN: '(',
  RPAREN: ')',
  COLON: ':',
  SEMI: ';',
  COMMA: ',',
  OP: 'op',          // || && ! == != ~= > < >= <=
  NEWLINE: 'newline',
  EOF: 'eof'
};

/*
 * Reserved words. `when` and `rule` are reserved even though the grammar
 * would allow them as identifiers - reserving them saves a lookahead in
 * parser.js and broke exactly one existing manifest (2019-03-08).
 */
const KEYWORDS = new Set([
  'schema', 'target', 'strict', 'module', 'entry', 'version',
  'provides', 'requires', 'when', 'flags', 'note', 'rule',
  'true', 'false'
]);

const OPERATORS = ['||', '&&', '==', '!=', '~=', '>=', '<=', '!', '>', '<'];

class Lexer {
  constructor(source, file) {
    this.source = source;
    this.file = file || '<memory>';
    this.pos = 0;
    this.line = 1;
    this.col = 1;
    this.tokens = [];
  }

  error(message) {
    const err = new Error(this.file + ':' + this.line + ':' + this.col + ': ' + message);
    err.file = this.file;
    err.line = this.line;
    err.col = this.col;
    throw err;
  }

  peek(offset) {
    return this.source.charAt(this.pos + (offset || 0));
  }

  advance() {
    const ch = this.source.charAt(this.pos++);
    if (ch === '\n') {
      this.line += 1;
      this.col = 1;
    } else {
      this.col += 1;
    }
    return ch;
  }

  push(kind, value, line, col) {
    this.tokens.push({ kind: kind, value: value, line: line, col: col });
  }

  skipInlineSpace() {
    while (this.pos < this.source.length) {
      const ch = this.peek();
      if (ch === ' ' || ch === '\t' || ch === '\r') {
        this.advance();
      } else if (ch === '/' && this.peek(1) === '/') {
        while (this.pos < this.source.length && this.peek() !== '\n') this.advance();
      } else if (ch === '(' && this.peek(1) === '*') {
        // nested block comments - grammar.ebnf allows nesting, this does not
        this.advance();
        this.advance();
        let depth = 1;
        while (this.pos < this.source.length && depth > 0) {
          if (this.peek() === '(' && this.peek(1) === '*') { depth += 1; this.advance(); this.advance(); }
          else if (this.peek() === '*' && this.peek(1) === ')') { depth -= 1; this.advance(); this.advance(); }
          else this.advance();
        }
        if (depth > 0) this.error('unterminated block comment');
      } else {
        break;
      }
    }
  }

  readString(line, col) {
    this.advance(); // opening quote
    let out = '';
    for (;;) {
      if (this.pos >= this.source.length) this.error('unterminated string');
      const ch = this.advance();
      if (ch === '"') break;
      if (ch === '\n') this.error('newline inside string literal');
      if (ch === '\\') {
        const esc = this.advance();
        if (esc === 'n') out += '\n';
        else if (esc === 't') out += '\t';
        else if (esc === '"' || esc === '\\') out += esc;
        else this.error('unsupported escape \\' + esc);
      } else {
        out += ch;
      }
    }
    this.push(TOKEN.STRING, out, line, col);
  }

  readIdent(line, col) {
    let out = '';
    while (/[A-Za-z0-9_-]/.test(this.peek())) out += this.advance();
    // dotted targets (x86_64.linux) are lexed as one ident by folding dots
    while (this.peek() === '.' && /[A-Za-z0-9]/.test(this.peek(1))) {
      out += this.advance();
      while (/[A-Za-z0-9_-]/.test(this.peek())) out += this.advance();
    }
    this.push(TOKEN.IDENT, out, line, col);
  }

  readNumber(line, col) {
    let out = '';
    while (/[0-9]/.test(this.peek())) out += this.advance();
    // Dotted numerics (1.2.0) lex as a single token so versions survive the
    // round-trip. This makes NUMBER tokens lossy for arithmetic - manifest
    // expressions never do arithmetic, so nobody has cared yet.
    while (this.peek() === '.' && /[0-9]/.test(this.peek(1))) {
      out += this.advance();
      while (/[0-9]/.test(this.peek())) out += this.advance();
    }
    // channel suffix: "1.2.0-rc.1" stays in one token so parseVersionField
    // never has to stitch tokens back together
    if (this.peek() === '-' && /[A-Za-z0-9]/.test(this.peek(1))) {
      out += this.advance();
      while (/[A-Za-z0-9._-]/.test(this.peek())) out += this.advance();
    }
    this.push(TOKEN.NUMBER, out, line, col);
  }

  run() {
    // UTF-8 BOM: editors on Windows save manifests with one; skip it instead
    // of reporting "unexpected character" at 1:1 (issue #37, fixed here first)
    if (this.source.charCodeAt(0) === 0xfeff) this.pos += 1; // no col bump

    for (;;) {
      this.skipInlineSpace();
      if (this.pos >= this.source.length) break;

      const line = this.line;
      const col = this.col;
      const ch = this.peek();

      if (ch === '\n') {
        this.advance();
        this.push(TOKEN.NEWLINE, '\n', line, col);
        continue;
      }
      if (ch === '"') { this.readString(line, col); continue; }
      if (/[A-Za-z_]/.test(ch)) { this.readIdent(line, col); continue; }
      if (/[0-9]/.test(ch)) { this.readNumber(line, col); continue; }

      const two = ch + this.peek(1);
      if (OPERATORS.indexOf(two) !== -1) {
        this.advance(); this.advance();
        this.push(TOKEN.OP, two, line, col);
        continue;
      }
      if (ch === '!' || ch === '>' || ch === '<') {
        this.advance();
        this.push(TOKEN.OP, ch, line, col);
        continue;
      }

      const singles = {
        '{': TOKEN.LBRACE, '}': TOKEN.RBRACE,
        '[': TOKEN.LBRACKET, ']': TOKEN.RBRACKET,
        '(': TOKEN.LPAREN, ')': TOKEN.RPAREN,
        ':': TOKEN.COLON, ';': TOKEN.SEMI, ',': TOKEN.COMMA
      };
      if (singles[ch]) {
        this.advance();
        this.push(singles[ch], ch, line, col);
        continue;
      }

      this.error('unexpected character ' + JSON.stringify(ch));
    }
    this.push(TOKEN.EOF, null, this.line, this.col);
    return this.tokens;
  }
}

function tokenize(source, file) {
  return new Lexer(source, file).run();
}

module.exports = { TOKEN: TOKEN, KEYWORDS: KEYWORDS, Lexer: Lexer, tokenize: tokenize };
