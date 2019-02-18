/*
 * Legacy Runtime - manifest parser.
 * experiments/parser/parser.js - February 2019.
 *
 * Recursive descent over the token stream from tokens.js. Produces a plain
 * JS object AST (no classes - the AST has to survive JSON round-trips into
 * the diagnostics cache).
 *
 * Error recovery: a bad field is skipped to the next ';' or '}' and a
 * diagnostic is recorded. Parsing continues so one run reports every
 * problem in the manifest, not just the first.
 *
 * Known gaps vs grammar.ebnf:
 *   - nested block comments are stripped by the lexer but nesting inside
 *     strings is not handled (issue #41)
 *   - `rule` bodies are parsed but not evaluated; expressions.js does that
 */

'use strict';

const { TOKEN, tokenize } = require('./tokens');

class Parser {
  constructor(tokens, file) {
    this.tokens = tokens.filter(function (t) { return t.kind !== TOKEN.NEWLINE; });
    this.file = file || '<memory>';
    this.index = 0;
    this.diagnostics = [];
  }

  current() { return this.tokens[this.index]; }
  peek(kind) { return this.current().kind === kind; }
  peekValue(value) {
    const tok = this.current();
    return tok.kind === TOKEN.IDENT && tok.value === value;
  }
  advance() { return this.tokens[this.index++]; }

  expect(kind, what) {
    if (!this.peek(kind)) {
      const tok = this.current();
      this.fail('expected ' + what + ', found ' + describe(tok));
      return null;
    }
    return this.advance();
  }

  fail(message) {
    const tok = this.current();
    this.diagnostics.push({
      file: this.file,
      line: tok.line,
      col: tok.col,
      message: message
    });
  }

  /*
   * Skip forward to a synchronisation point. Field-level recovery stops at
   * ';' or a closing brace; module-level recovery stops at '}' so a broken
   * field never swallows the next module.
   */
  recover(stopAtBrace) {
    let depth = 0;
    for (;;) {
      const tok = this.current();
      if (tok.kind === TOKEN.EOF) return;
      if (tok.kind === TOKEN.SEMI && depth === 0) { this.advance(); return; }
      if (tok.kind === TOKEN.LBRACE) depth += 1;
      if (tok.kind === TOKEN.RBRACE) {
        if (depth === 0) {
          if (stopAtBrace) { this.advance(); return; }
          return;
        }
        depth -= 1;
      }
      this.advance();
    }
  }

  parseManifest() {
    const node = {
      type: 'Manifest',
      schema: null,
      targets: [],
      strict: false,
      modules: [],
      rules: []
    };

    while (!this.peek(TOKEN.EOF)) {
      const tok = this.current();
      if (tok.kind !== TOKEN.IDENT) {
        this.fail('expected directive or module, found ' + describe(tok));
        this.recover(false);
        continue;
      }
      switch (tok.value) {
        case 'schema': this.parseSchema(node); break;
        case 'target': this.parseTarget(node); break;
        case 'strict': this.parseStrict(node); break;
        case 'module': node.modules.push(this.parseModule()); break;
        case 'rule': node.rules.push(this.parseRule()); break;
        default:
          this.fail('unknown top-level construct "' + tok.value + '"');
          this.recover(false);
      }
    }
    return node;
  }

  parseSchema(node) {
    this.advance();
    this.expect(TOKEN.COLON, '":" after schema');
    const value = this.expect(TOKEN.STRING, 'schema string');
    if (value) node.schema = value.value;
    this.expect(TOKEN.SEMI, '";" after schema');
  }

  parseTarget(node) {
    this.advance();
    this.expect(TOKEN.COLON, '":" after target');
    if (this.peek(TOKEN.LBRACKET)) {
      this.advance();
      while (!this.peek(TOKEN.RBRACKET) && !this.peek(TOKEN.EOF)) {
        const ident = this.expect(TOKEN.IDENT, 'target name');
        if (ident) node.targets.push(ident.value);
        if (this.peek(TOKEN.COMMA)) this.advance();
        else break;
      }
      this.expect(TOKEN.RBRACKET, '"]" closing target list');
    } else {
      const ident = this.expect(TOKEN.IDENT, 'target name');
      if (ident) node.targets.push(ident.value);
    }
    this.expect(TOKEN.SEMI, '";" after target');
  }

  parseStrict(node) {
    this.advance();
    this.expect(TOKEN.COLON, '":" after strict');
    if (this.peek(TOKEN.IDENT) && (this.current().value === 'true' || this.current().value === 'false')) {
      node.strict = this.advance().value === 'true';
    } else {
      this.fail('strict must be true or false');
      this.recover(false);
      return;
    }
    this.expect(TOKEN.SEMI, '";" after strict');
  }

  parseModule() {
    const start = this.advance(); // 'module'
    const name = this.expect(TOKEN.IDENT, 'module id');
    const node = {
      type: 'Module',
      id: name ? name.value : '<error>',
      line: start.line,
      fields: {}
    };

    // optional inline version: module foo 1.2.0 { ... }
    if (this.peek(TOKEN.NUMBER)) {
      node.fields.version = this.parseVersionValue();
    }

    if (!this.expect(TOKEN.LBRACE, '"{" to open module body')) {
      this.recover(false);
      return node;
    }

    const FIELD_NAMES = ['entry', 'version', 'provides', 'requires', 'when', 'flags', 'note'];
    while (!this.peek(TOKEN.RBRACE) && !this.peek(TOKEN.EOF)) {
      const key = this.current();
      if (key.kind !== TOKEN.IDENT || FIELD_NAMES.indexOf(key.value) === -1) {
        this.fail('unknown field ' + describe(key) + ' in module "' + node.id + '"');
        this.recover(true);
        continue;
      }
      this.advance();
      this.expect(TOKEN.COLON, ':' + ' after field "' + key.value + '"');
      node.fields[key.value] = this.parseFieldValue(key.value);
      if (this.peek(TOKEN.SEMI)) this.advance();
      else if (!this.peek(TOKEN.RBRACE)) this.fail('expected ";" after field "' + key.value + '"');
    }
    this.expect(TOKEN.RBRACE, '"}" closing module "' + node.id + '"');
    return node;
  }

  parseVersionValue() {
    // inline version after the module id; the lexer keeps dotted numerics
    // together so "1.2.0" is one NUMBER token
    return this.advance().value;
  }

  parseFieldValue(name) {
    switch (name) {
      case 'entry':
      case 'note': {
        const str = this.expect(TOKEN.STRING, name + ' string');
        return str ? str.value : null;
      }
      case 'version':
        return this.parseVersionField();
      case 'provides':
      case 'requires':
      case 'flags':
        return this.parseStringList();
      case 'when':
        return this.parseExpression();
      default:
        return null;
    }
  }

  parseVersionField() {
    if (this.peek(TOKEN.NUMBER)) return this.advance().value; // 1.2.0 / 1.2.0-rc.1
    const ident = this.expect(TOKEN.IDENT, 'version');         // v2 / next / rc
    return ident ? ident.value : null;
  }

  parseStringList() {
    const list = [];
    if (!this.expect(TOKEN.LBRACKET, '"[" to open list')) return list;
    while (!this.peek(TOKEN.RBRACKET) && !this.peek(TOKEN.EOF)) {
      const str = this.expect(TOKEN.STRING, 'list entry');
      if (str) list.push(str.value);
      if (this.peek(TOKEN.COMMA)) this.advance();
      else break;
    }
    this.expect(TOKEN.RBRACKET, '"]" closing list');
    return list;
  }

  parseRule() {
    const start = this.advance(); // 'rule'
    const name = this.expect(TOKEN.IDENT, 'rule name');
    const node = {
      type: 'Rule',
      name: name ? name.value : '<error>',
      line: start.line,
      when: null,
      modules: []
    };
    if (this.peekValue('when')) {
      this.advance();
      node.when = this.parseExpression();
    } else {
      this.fail('rule "' + node.name + '" is missing a when clause');
    }
    if (!this.expect(TOKEN.LBRACE, '"{" to open rule body')) return node;
    while (!this.peek(TOKEN.RBRACE) && !this.peek(TOKEN.EOF)) {
      if (this.peekValue('module')) node.modules.push(this.parseModule());
      else {
        this.fail('only modules are allowed inside a rule body');
        this.recover(true);
      }
    }
    this.expect(TOKEN.RBRACE, '"}" closing rule "' + node.name + '"');
    return node;
  }

  /*
   * expression := or ; or := and { "||" and } ; and := not { "&&" not } ;
   * not := [ "!" ] primary ; primary := "(" expr ")" | comparison | bool | ident
   */
  parseExpression() { return this.parseOr(); }

  parseOr() {
    let left = this.parseAnd();
    while (this.peek(TOKEN.OP) && this.current().value === '||') {
      this.advance();
      left = { type: 'Binary', op: '||', left: left, right: this.parseAnd() };
    }
    return left;
  }

  parseAnd() {
    let left = this.parseNot();
    while (this.peek(TOKEN.OP) && this.current().value === '&&') {
      this.advance();
      left = { type: 'Binary', op: '&&', left: left, right: this.parseNot() };
    }
    return left;
  }

  parseNot() {
    if (this.peek(TOKEN.OP) && this.current().value === '!') {
      this.advance();
      return { type: 'Unary', op: '!', operand: this.parseNot() };
    }
    return this.parsePrimary();
  }

  parsePrimary() {
    if (this.peek(TOKEN.LPAREN)) {
      this.advance();
      const inner = this.parseExpression();
      this.expect(TOKEN.RPAREN, '")"');
      return inner;
    }
    if (this.peek(TOKEN.OP) && ['==', '!=', '~=', '>', '<', '>=', '<='].indexOf(this.current().value) !== -1) {
      // comparison without a left operand - grammar does not allow it, but
      // report it as a diagnostic instead of crashing
      this.fail('comparison operator with no left operand');
      const op = this.advance().value;
      return { type: 'Binary', op: op, left: { type: 'Ident', name: '?' }, right: this.parseOperand() };
    }
    if (this.peek(TOKEN.IDENT) && (this.current().value === 'true' || this.current().value === 'false')) {
      return { type: 'Bool', value: this.advance().value === 'true' };
    }

    const left = this.parseOperand();
    if (this.peek(TOKEN.OP) && ['==', '!=', '~=', '>', '<', '>=', '<='].indexOf(this.current().value) !== -1) {
      const op = this.advance().value;
      return { type: 'Binary', op: op, left: left, right: this.parseOperand() };
    }
    return left;
  }

  parseOperand() {
    if (this.peek(TOKEN.STRING)) return { type: 'Str', value: this.advance().value };
    if (this.peek(TOKEN.NUMBER)) return { type: 'Num', value: parseFloat(this.advance().value) };
    if (this.peek(TOKEN.IDENT)) {
      const name = this.advance().value;
      if (name === 'true' || name === 'false') return { type: 'Bool', value: name === 'true' };
      return { type: 'Ident', name: name };
    }
    this.fail('expected operand, found ' + describe(this.current()));
    return { type: 'Ident', name: '<error>' };
  }
}

function describe(tok) {
  if (tok.kind === TOKEN.EOF) return 'end of input';
  if (tok.kind === TOKEN.STRING) return 'string ' + JSON.stringify(tok.value);
  return tok.kind + ' ' + JSON.stringify(tok.value);
}

function parse(source, file) {
  const parser = new Parser(tokenize(source, file), file);
  const ast = parser.parseManifest();
  return { ast: ast, diagnostics: parser.diagnostics };
}

if (require.main === module) {
  const fs = require('fs');
  const path = process.argv[2];
  if (!path) {
    console.error('usage: parser.js <manifest.lrm>');
    process.exit(2);
  }
  const result = parse(fs.readFileSync(path, 'utf8'), path);
  if (result.diagnostics.length > 0) {
    result.diagnostics.forEach(function (d) {
      console.error(d.file + ':' + d.line + ':' + d.col + ': ' + d.message);
    });
    process.exit(1);
  }
  console.log(JSON.stringify(result.ast, null, 2));
}

module.exports = { Parser: Parser, parse: parse };
