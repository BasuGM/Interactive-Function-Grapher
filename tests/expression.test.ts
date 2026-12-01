import { describe, expect, it } from "vitest";
import { analyzeExpression, formatExpression } from "../lib/expression";

function evaluate(source: string, x: number, parameters: Record<string, number> = {}) {
  const result = analyzeExpression(source);
  if (result.kind !== "ready") throw new Error(`Could not compile "${source}"`);
  return result.evaluate(new Map(Object.entries({ ...parameters, x })));
}

describe("expression parsing", () => {
  it("identifies distinct parameters in first-use order and caches compiled expressions across input forms", () => {
    const expression = analyzeExpression("y = b*x + a*x^2 + b + pi + sin(x) + e");
    expect(expression).toMatchObject({ kind: "ready", parameters: ["b", "a"] });
    expect(analyzeExpression("f(x) = b*x + a*x^2 + b + pi + sin(x) + e")).toBe(expression);
    expect(analyzeExpression("b*x + a*x^2 + b + pi + sin(x) + e")).toBe(expression);
  });

  it.each([
    ["m*x + b", 3, { m: 2, b: 1 }, 7],
    ["a*x^2 + b*x + c", 2, { a: 2, b: 1, c: -1 }, 9],
    ["2 x^3 - x", -2, {}, -14],
    ["sin(pi*x/2)", 1, {}, 1],
    ["exp(x) + e^x", 1, {}, 2 * Math.E],
    ["log(x) + log10(100) + log(8,2)", Math.E, {}, 6],
    ["1/(x-h)", 3, { h: 1 }, 0.5],
    ["abs(x) + sqrt(9)", -2, {}, 5],
    ["pow(x, 3) + cbrt(-8)", 2, {}, 6],
  ])("evaluates %s", (source, x, parameters, expected) => {
    expect(evaluate(source, x, parameters)).toBeCloseTo(expected);
  });

  it.each(["sqrt(-1)", "log(0)", "1/x", "(-1)^0.5", "exp(1000)"])("leaves non-finite and non-real results undefined for %s", (source) => {
    expect(evaluate(source, 0)).toBeUndefined();
  });

  it.each(["y =", "x +", "a = 1", "y = x; x", "sqrt(1, 2)", "unknown(x)", "x[1]", "[x,2]", "true", "x > 1"])("rejects %s", (source) => {
    expect(analyzeExpression(source).kind).toBe("error");
  });

  it("provides a safe formatted preview", () => {
    const result = analyzeExpression("f(x) = sqrt(x)");
    if (result.kind !== "ready") throw new Error("Invalid expression");
    expect(formatExpression("f(x) = sqrt(x)", result.tex)).toContain("katex");
    expect(result.tex).toContain("\\sqrt");
  });
});
