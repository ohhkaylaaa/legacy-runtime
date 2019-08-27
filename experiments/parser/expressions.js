/*
 * Legacy Runtime - manifest value expressions.
 * experiments/parser/expressions.js - August 2019.
 *
 * Evaluates the AST nodes produced by parser.js against a target profile.
 * Used to decide whether a `rule` (or a module's `when:` field) applies to
 * the profile the runtime is booting for.
 *
 * Semantics:
 *   ident            -> looked up in the profile, then in flags; missing is
 *                       undefined and propagates as `undefined` (falsy, but
 *                       distinguishable via typeof in diagnostics)
 *   "str" / number   -> literal
 *   == !=            -> strict equality after coercion of numbers
 *   ~=               -> glob match, only '*' wildcards (anchored both ends)
 *   > < >= <=        -> numeric comparison; non-numeric operands compare as 0
 *   && || !          -> JS truthiness, but always returns a boolean
 *
 * The coercion rules here are deliberately loose. They were written against
 * the three profiles that existed in 2019 and have not been revisited since
 * the architecture layer gained real ABI descriptors.
 */

'use strict';

class EvalError {
  constructor(message, node) {
    this.message = message;
    this.node = node;
  }
}

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp('^' + escaped + '$');
}

function lookup(name, profile) {
  if (profile && Object.prototype.hasOwnProperty.call(profile, name)) {
    return profile[name];
  }
  if (profile && Array.isArray(profile.flags) && profile.flags.indexOf(name) !== -1) {
    return true;
  }
  return undefined;
}

function asNumber(value) {
  const n = Number(value);
  return Number.isNaN(n) ? 0 : n;
}

function evaluate(node, profile) {
  if (!node) return undefined;

  switch (node.type) {
    case 'Bool':
      return node.value;

    case 'Str':
      return node.value;

    case 'Num':
      return node.value;

    case 'Ident':
      return lookup(node.name, profile);

    case 'Unary': {
      if (node.op === '!') return !evaluate(node.operand, profile);
      throw new EvalError('unsupported unary operator ' + node.op, node);
    }

    case 'Binary':
      return evaluateBinary(node, profile);

    default:
      throw new EvalError('unknown expression node ' + node.type, node);
  }
}

function evaluateBinary(node, profile) {
  const op = node.op;

  if (op === '&&') {
    return Boolean(evaluate(node.left, profile)) && Boolean(evaluate(node.right, profile));
  }
  if (op === '||') {
    return Boolean(evaluate(node.left, profile)) || Boolean(evaluate(node.right, profile));
  }

  const left = evaluate(node.left, profile);
  const right = evaluate(node.right, profile);

  switch (op) {
    case '==': return left === right || String(left) === String(right);
    case '!=': return !(left === right || String(left) === String(right));
    case '~=':
      if (typeof right !== 'string') throw new EvalError('~= requires a string pattern', node);
      return globToRegExp(right).test(String(left));
    case '>':  return asNumber(left) > asNumber(right);
    case '<':  return asNumber(left) < asNumber(right);
    case '>=': return asNumber(left) >= asNumber(right);
    case '<=': return asNumber(left) <= asNumber(right);
    default:
      throw new EvalError('unsupported operator ' + op, node);
  }
}

/*
 * Convenience wrapper: evaluate and coerce to boolean. A profile that is
 * missing the identifiers an expression needs makes the rule inactive
 * rather than failing the boot - see NOTES-1908.md, decision 2.
 */
function applies(node, profile) {
  try {
    return Boolean(evaluate(node, profile));
  } catch (err) {
    if (err instanceof EvalError) return false;
    throw err;
  }
}

module.exports = {
  EvalError: EvalError,
  evaluate: evaluate,
  applies: applies,
  globToRegExp: globToRegExp
};
