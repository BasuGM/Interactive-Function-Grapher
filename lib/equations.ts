export const curveColors = ["Blue", "Orange", "Teal", "Violet", "Pink", "Green"] as const;

export type EquationTemplate = { name: string; source: string; values: Record<string, number> };

export const templates: EquationTemplate[] = [
  { name: "Linear", source: "y = m*x + b", values: { m: 1, b: 0 } },
  { name: "Quadratic", source: "y = a*x^2 + b*x + c", values: { a: 0.5, b: 0, c: -2 } },
  { name: "Polynomial", source: "y = a*x^3 + b*x", values: { a: 0.2, b: -1 } },
  { name: "Trigonometric", source: "y = a*sin(b*x)", values: { a: 2, b: 1 } },
  { name: "Exponential", source: "y = a*exp(b*x)", values: { a: 1, b: 0.5 } },
  { name: "Logarithmic", source: "y = a*log(x)", values: { a: 2 } },
  { name: "Rational", source: "y = a/(x - h)", values: { a: 2, h: 1 } },
  { name: "Absolute value", source: "y = a*abs(x - h) + k", values: { a: 1, h: 0, k: 0 } },
];
