/**
 * Manifest token kinds and AST node types.
 *
 * Port of experiments/parser (JS, 2019) to TypeScript, May 2022. The AST
 * shape is deliberately unchanged - diagnostics recorded against the old
 * parser still locate the same nodes - but everything is typed now, and
 * the `any`-shaped expression nodes from the JS version became a
 * discriminated union.
 */

export enum TokenKind {
  Ident = "ident",
  String = "string",
  Number = "number",
  LBrace = "{",
  RBrace = "}",
  LBracket = "[",
  RBracket = "]",
  LParen = "(",
  RParen = ")",
  Colon = ":",
  Semi = ";",
  Comma = ",",
  Op = "op",
  Eof = "eof",
}

export interface Token {
  kind: TokenKind;
  /** Raw text for idents/numbers, decoded value for strings, operator text for Op. */
  value: string;
  line: number;
  col: number;
}

export interface Diagnostic {
  file: string;
  line: number;
  col: number;
  message: string;
  /** "error" stops the build; "warning" is recorded and ignored. */
  severity: "error" | "warning";
}

/* ------------------------------------------------------------------ AST */

export type Expression =
  | { type: "Bool"; value: boolean }
  | { type: "Str"; value: string }
  | { type: "Num"; value: number }
  | { type: "Ident"; name: string }
  | { type: "Unary"; op: "!"; operand: Expression }
  | { type: "Binary"; op: BinaryOp; left: Expression; right: Expression };

export type BinaryOp =
  | "||"
  | "&&"
  | "=="
  | "!="
  | "~="
  | ">"
  | "<"
  | ">="
  | "<=";

export interface ModuleNode {
  type: "Module";
  id: string;
  line: number;
  fields: {
    entry?: string;
    version?: string;
    provides?: string[];
    requires?: string[];
    when?: Expression;
    flags?: string[];
    note?: string;
  };
}

export interface RuleNode {
  type: "Rule";
  name: string;
  line: number;
  when: Expression | null;
  modules: ModuleNode[];
}

export interface ManifestNode {
  type: "Manifest";
  schema: string | null;
  targets: string[];
  strict: boolean;
  modules: ModuleNode[];
  rules: RuleNode[];
}

export interface ParseResult {
  ast: ManifestNode;
  diagnostics: Diagnostic[];
}
