import { describe, expect, it } from "vitest";
import { sampleCurve, type Viewport } from "../lib/plot";

const viewport: Viewport = { xMin: -5, yMax: 5, width: 600, height: 600, scale: 60 };

function sections(path: string) {
  return path.split("M").filter(Boolean).map((part) => part.split("L").map((point) => point.split(",").map(Number)));
}

function expectGap(path: string, x: number) {
  const xPixel = (x - viewport.xMin) * viewport.scale;
  const segments = sections(path);
  expect(segments.some((points) => points.every(([x]) => x < xPixel))).toBe(true);
  expect(segments.some((points) => points.every(([x]) => x > xPixel))).toBe(true);
  expect(segments.some((points) => points[0][0] < xPixel && points.at(-1)![0] > xPixel)).toBe(false);
}

describe("adaptive curve sampling", () => {
  it("separates the branches of a shifted rational function", () => {
    const pole = 0.417;
    expectGap(sampleCurve((x) => 1 / (x - pole), viewport), pole);
  });

  it("separates tangent branches on both sides of their poles", () => {
    const shift = 0.22;
    const path = sampleCurve((x) => Math.tan(x - shift), viewport);
    expectGap(path, shift + Math.PI / 2);
    expectGap(path, shift - Math.PI / 2);
  });

  it.each([Math.sqrt, Math.log])("leaves region outside the real domain empty", (fn) => {
    const points = sections(sampleCurve(fn, viewport)).flat();
    expect(points.length).toBeGreaterThan(0);
    expect(points.every(([x]) => x >= 300)).toBe(true);
  });

  it("preserves and clips a continuous steep curve", () => {
    const points = sections(sampleCurve((x) => 1600 * x, viewport));
    expect(points).toHaveLength(1);
    expect(points[0][0][1]).toBe(600);
    expect(points[0].at(-1)![1]).toBe(0);
  });
});
