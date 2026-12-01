export type Viewport = {
  xMin: number;
  yMax: number;
  width: number;
  height: number;
  scale: number;
};

type Point = { x: number; y: number };

const MAX_SAMPLES = 8192;
const MAX_DEPTH = 7;
const CURVE_TOLERANCE = 0.65;

function clipSegment(left: Point, right: Point, height: number): [Point, Point] | undefined {
  if ((left.y < 0 && right.y < 0) || (left.y > height && right.y > height)) return;
  const clipPoint = (point: Point, other: Point): Point => {
    const y = Math.max(0, Math.min(height, point.y));
    if (y === point.y) return point;
    const fraction = (y - point.y) / (other.y - point.y);
    return { x: point.x + (other.x - point.x) * fraction, y };
  };
  return [clipPoint(left, right), clipPoint(right, left)];
}

export function sampleCurve(evaluate: (x: number) => number | undefined, viewport: Viewport): string {
  const { xMin, yMax, width, height, scale } = viewport;
  const commands: string[] = [];
  let lastPoint: Point | undefined;
  let remaining = MAX_SAMPLES;

  function sample(x: number): Point | undefined {
    if (remaining-- <= 0) return;
    const value = evaluate(xMin + x / scale);
    if (value === undefined || !Number.isFinite(value)) return;
    // Limit off-screen coordinates so interpolation stays finite, even for very large powers.
    return { x, y: Math.max(-1e100, Math.min(1e100, (yMax - value) * scale)) };
  }

  function draw(left: Point, right: Point) {
    const clipped = clipSegment(left, right, height);
    if (!clipped) {
      lastPoint = undefined;
      return;
    }
    const [start, end] = clipped;
    if (!lastPoint || start.x !== lastPoint.x || start.y !== lastPoint.y) {
      commands.push(`M${start.x.toFixed(2)},${start.y.toFixed(2)}`);
    }
    commands.push(`L${end.x.toFixed(2)},${end.y.toFixed(2)}`);
    lastPoint = end;
  }

  function subdivide(start: number, end: number, left: Point | undefined, right: Point | undefined, depth: number) {
    if (remaining <= 0) {
      lastPoint = undefined;
      return;
    }
    const mid = (start + end) / 2;
    const middle = sample(mid);
    if (left && middle && right) {
      const linearY = (left.y + right.y) / 2;
      if (Math.abs(middle.y - linearY) <= CURVE_TOLERANCE) {
        draw(left, right);
        return;
      }
    }
    if (depth >= MAX_DEPTH || (!left && !middle && !right)) {
      lastPoint = undefined;
      return;
    }
    subdivide(start, mid, left, middle, depth + 1);
    subdivide(mid, end, middle, right, depth + 1);
  }

  // Evaluate the coarse endpoints up front so a difficult section cannot consume their budget.
  const intervals = Math.min(512, Math.max(1, Math.ceil(width / 5)));
  const positions = Array.from({ length: intervals + 1 }, (_, index) => (index / intervals) * width);
  const points = positions.map(sample);
  for (let index = 0; index < intervals; index++) {
    subdivide(positions[index], positions[index + 1], points[index], points[index + 1], 0);
  }
  return commands.join("");
}

export function gridInterval(scale: number, width: number) {
  const target = width < 520 ? 60 : 84;
  const ratio = target / scale;
  const base = 10 ** Math.floor(Math.log10(ratio));
  const normalized = ratio / base;
  const step = [1, 2, 5, 10].find((factor, index, factors) =>
    index === factors.length - 1 || normalized < Math.sqrt(factor * factors[index + 1]),
  ) ?? 10;
  return base * step;
}
