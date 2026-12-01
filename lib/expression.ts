import katex from "katex";
import { parse, type ConstantNode, type FunctionNode, type MathNode, type OperatorNode, type ParenthesisNode, type SymbolNode } from "mathjs/number";

const functions: ReadonlyMap<string, readonly number[]> = new Map([
  ...["sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh", "sqrt", "cbrt",
    "exp", "log10", "log2", "abs", "floor", "ceil", "round", "sign"].map(
    (name): [string, number[]] => [name, [1]],
  ),
  ["log", [1, 2]],
  ["nthRoot", [1, 2]],
  ["pow", [2]],
]);
const constants = new Set(["pi", "e"]);
const reserved = new Set(["y", "f", "i", "true", "false", "null", "undefined", "Infinity", "NaN",
  "constructor", "prototype", "__proto__", "end"]);
const operators = new Set(["+", "-", "*", "/", "^"]);
export const MAX_EXPRESSION_LENGTH = 500;

type CompiledExpression = {
  kind: "ready";
  parameters: readonly string[];
  evaluate: (scope: Map<string, number>) => number | undefined;
  tex: string;
};

export type ExpressionResult = CompiledExpression | { kind: "empty" } | { kind: "error"; message: string };

const cache = new Map<string, ExpressionResult>();

function validate(node: MathNode, parameters: Set<string>, budget: { remaining: number }, depth = 0): void {
  if (--budget.remaining < 0 || depth > 48) {
    throw new Error("This expression is too complex. Try splitting it into smaller expressions.");
  }
  switch (node.type) {
    case "ConstantNode": {
      const { value } = node as ConstantNode;
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new Error("Use finite numbers in the expression.");
      }
      break;
    }
    case "ParenthesisNode":
      validate((node as ParenthesisNode).content, parameters, budget, depth + 1);
      break;
    case "OperatorNode": {
      const operator = node as OperatorNode;
      if (!operators.has(operator.op)) {
        throw new Error("Use arithmetic operators such as +, −, *, /, and ^.");
      }
      operator.args.forEach((arg) => validate(arg, parameters, budget, depth + 1));
      break;
    }
    case "FunctionNode": {
      const call = node as FunctionNode;
      const name = call.fn.type === "SymbolNode" ? (call.fn as SymbolNode).name : "";
      const arities = functions.get(name);
      if (!arities) {
        throw new Error(name ? `Unknown function “${name}”. For multiplication, use *.` : "Use a named math function.");
      }
      if (!arities.includes(call.args.length)) {
        throw new Error(`${name} expects ${arities.join(" or ")} argument${arities[0] > 1 || arities.length > 1 ? "s" : ""}.`);
      }
      call.args.forEach((arg) => validate(arg, parameters, budget, depth + 1));
      break;
    }
    case "SymbolNode": {
      const { name } = node as SymbolNode;
      if (name === "x" || constants.has(name)) break;
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(name) || reserved.has(name) || functions.has(name)) {
        throw new Error(`“${name}” is reserved or is not a valid parameter name.`);
      }
      parameters.add(name);
      break;
    }
    default:
      throw new Error("Enter a single expression in x using numbers, parameters, and supported functions.");
  }
}

function compile(expression: string): ExpressionResult {
  let node: MathNode;
  try {
    node = parse(expression);
  } catch {
    return { kind: "error", message: "Check for a missing operand, operator, or parenthesis." };
  }

  const parameters = new Set<string>();
  try {
    validate(node, parameters, { remaining: 256 });
  } catch (error) {
    return { kind: "error", message: (error as Error).message };
  }

  try {
    const compiled = node.compile();
    return {
      kind: "ready",
      parameters: [...parameters],
      tex: node.toTex({ parenthesis: "auto", implicit: "hide" }),
      evaluate(scope) {
        try {
          const result: unknown = compiled.evaluate(scope);
          return typeof result === "number" && Number.isFinite(result) ? result : undefined;
        } catch {
          return undefined;
        }
      },
    };
  } catch {
    return { kind: "error", message: "This expression could not be evaluated." };
  }
}

export function analyzeExpression(source: string): ExpressionResult {
  if (!source.trim()) return { kind: "empty" };
  if (source.length > MAX_EXPRESSION_LENGTH) {
    return { kind: "error", message: `Use at most ${MAX_EXPRESSION_LENGTH} characters per equation.` };
  }
  const expression = source.trim().replace(/^(?:y|f\s*\(\s*x\s*\))\s*=(?!=)\s*/, "").trim();
  if (!expression) return { kind: "error", message: "Enter an expression after the equals sign." };
  const existing = cache.get(expression);
  if (existing) return existing;

  const result = compile(expression);
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(expression, result);
  return result;
}

export function formatExpression(source: string, tex: string) {
  const prefix = /^\s*f\s*\(\s*x\s*\)\s*=/.test(source) ? "f(x)=" : "y=";
  return katex.renderToString(prefix + tex, { throwOnError: false, trust: false });
}
