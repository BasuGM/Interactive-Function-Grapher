"use client";

import { useGesture } from "@use-gesture/react";
import { Focus, Minus, Plus } from "lucide-react";
import { Coordinates, Mafs, useTransformContext, vec } from "mafs";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { analyzeExpression } from "@/lib/expression";
import { gridInterval, sampleCurve, type Viewport } from "@/lib/plot";
import { useWorkspace, type Equation } from "@/lib/workspace";
import { GraphExportMenu } from "./graph-export-menu";
import { Button } from "./ui/button";

const DEFAULT_CAMERA = { x: 0, y: 0, zoom: 1 };
const MIN_ZOOM = 0.08;
const MAX_ZOOM = 32;
const STEP_ZOOM_DURATION = 180;
const WHEEL_ZOOM_DURATION = 100;
type Camera = typeof DEFAULT_CAMERA;
type Dimensions = { width: number; height: number };
type ZoomTransition = {
  from: Camera;
  toZoom: number;
  anchor: { x: number; y: number };
  width: number;
  startTime: number;
  duration: number;
};

function pixelsPerUnit(width: number, zoom: number) {
  return Math.min(56, width / 12) * zoom;
}

function boundedZoom(zoom: number) {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

function cameraAtZoom({ from, anchor, width }: ZoomTransition, zoom: number): Camera {
  const shift = 1 / pixelsPerUnit(width, from.zoom) - 1 / pixelsPerUnit(width, zoom);
  return { x: from.x + anchor.x * shift, y: from.y - anchor.y * shift, zoom };
}

function formatCoordinate(value: number) {
  return (Math.abs(value) < 0.005 ? 0 : value).toFixed(2);
}

const Curve = memo(function Curve({ equation, viewport }: { equation: Equation; viewport: Viewport }) {
  const expression = useMemo(() => analyzeExpression(equation.source), [equation.source]);
  const evaluate = useMemo(() => {
    if (expression.kind !== "ready") return;
    const scope = new Map(expression.parameters.map((name) => [name, equation.sliders[name]?.value ?? 1]));
    return (x: number) => {
      scope.set("x", x);
      return expression.evaluate(scope);
    };
  }, [expression, equation.sliders]);
  const path = useMemo(() => equation.visible && evaluate ? sampleCurve(evaluate, viewport) : "", [equation.visible, evaluate, viewport]);
  if (!path) return null;

  return <path data-curve={equation.id} d={path} fill="none" style={{ stroke: `var(--curve-${equation.color})` }} strokeWidth={2.35} strokeLinecap="round" strokeLinejoin="round" />;
});

function PlotLayer({ equations, viewport }: { equations: Equation[]; viewport: Viewport }) {
  const { viewTransform } = useTransformContext();
  const { xMin, yMax, width, height, scale } = viewport;
  const [left, top] = vec.transform([xMin, yMax], viewTransform);
  const xAxisY = yMax * scale;
  const yAxisX = -xMin * scale;

  return (
    <g transform={`translate(${left}, ${top})`}>
      {equations.map((equation) => <Curve key={equation.id} equation={equation} viewport={viewport} />)}
      {xAxisY > 20 && xAxisY < height - 20 && <text className="axis-name" x={width - 13} y={xAxisY - 9} textAnchor="end">x</text>}
      {yAxisX > 20 && yAxisX < width - 20 && <text className="axis-name" x={yAxisX - 10} y={18} textAnchor="end">y</text>}
    </g>
  );
}

const GraphCanvas = memo(function GraphCanvas({ equations, camera, dimensions }: {
  equations: Equation[]; camera: Camera; dimensions: Dimensions;
}) {
  const { width, height } = dimensions;
  const viewport = useMemo(() => {
    const scale = pixelsPerUnit(width, camera.zoom);
    return { width, height, scale, xMin: camera.x - width / (2 * scale), yMax: camera.y + height / (2 * scale) };
  }, [width, height, camera]);
  const { xMin, yMax, scale } = viewport;
  const { xAxis, yAxis } = useMemo(() => {
    const axis = { lines: gridInterval(scale, width), subdivisions: 4 };
    function tickLabel(value: number, position: number, size: number) {
      const label = String(Number(value.toPrecision(9)));
      const inset = Math.max(10, label.length * 4);
      return position >= inset && position <= size - inset ? label : "";
    }
    return {
      xAxis: { ...axis, labels: (value: number) => tickLabel(value, (value - xMin) * scale, width) },
      yAxis: { ...axis, labels: (value: number) => tickLabel(value, (yMax - value) * scale, height) },
    };
  }, [height, scale, width, xMin, yMax]);
  return (
    <div aria-hidden="true">
      <Mafs width={width} height={height} pan={false} zoom={false} preserveAspectRatio={false}
        viewBox={{ x: [xMin, xMin + width / scale], y: [yMax - height / scale, yMax], padding: 0 }}>
        <Coordinates.Cartesian xAxis={xAxis} yAxis={yAxis} />
        <PlotLayer equations={equations} viewport={viewport} />
      </Mafs>
    </div>
  );
});

function usePlotEquations() {
  const [equations, setEquations] = useState(() => useWorkspace.getState().equations);
  useEffect(() => {
    let frame: number | undefined;
    const unsubscribe = useWorkspace.subscribe((state, previous) => {
      if (state.equations === previous.equations || frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        setEquations(useWorkspace.getState().equations);
      });
    });
    setEquations(useWorkspace.getState().equations);
    return () => {
      unsubscribe();
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, []);
  return equations;
}

export function GraphPanel() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState<Dimensions>({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Camera>(DEFAULT_CAMERA);
  const currentCamera = useRef<Camera>(DEFAULT_CAMERA);
  const cameraFrame = useRef<number | undefined>(undefined);
  const zoomTransition = useRef<ZoomTransition | undefined>(undefined);
  const motionPreference = useRef<MediaQueryList | undefined>(undefined);
  const [cursor, setCursor] = useState<{ x: number; y: number }>();
  const equations = usePlotEquations();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let previous: Dimensions | undefined;
    function measure() {
      if (!canvas) return;
      const size = { width: canvas.clientWidth, height: canvas.clientHeight };
      if (size.width === previous?.width && size.height === previous.height) return;
      previous = size;
      zoomTransition.current = undefined;
      setDimensions(size);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  const scheduleCameraFrame = useCallback(function scheduleCameraFrame() {
    if (cameraFrame.current !== undefined) return;
    cameraFrame.current = requestAnimationFrame((time) => {
      cameraFrame.current = undefined;
      const transition = zoomTransition.current;
      if (transition) {
        const { from, toZoom, startTime, duration } = transition;
        const progress = Math.max(0, Math.min(1, (time - startTime) / duration));
        const eased = 1 - (1 - progress) ** 3;
        const zoom = progress === 1 ? toZoom : from.zoom * (toZoom / from.zoom) ** eased;
        currentCamera.current = cameraAtZoom(transition, zoom);
        if (progress === 1) zoomTransition.current = undefined;
      }
      setCamera(currentCamera.current);
      if (zoomTransition.current) scheduleCameraFrame();
    });
  }, []);

  const updateCamera = useCallback((update: (value: Camera) => Camera) => {
    zoomTransition.current = undefined;
    currentCamera.current = update(currentCamera.current);
    scheduleCameraFrame();
  }, [scheduleCameraFrame]);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    motionPreference.current = preference;
    function handlePreferenceChange() {
      const transition = zoomTransition.current;
      if (preference.matches && transition) {
        updateCamera(() => cameraAtZoom(transition, transition.toZoom));
      }
    }
    preference.addEventListener("change", handlePreferenceChange);
    return () => {
      preference.removeEventListener("change", handlePreferenceChange);
      if (cameraFrame.current !== undefined) cancelAnimationFrame(cameraFrame.current);
      cameraFrame.current = undefined;
      zoomTransition.current = undefined;
    };
  }, [updateCamera]);

  const zoomAt = useCallback((factor: number, anchor = { x: 0, y: 0 }, duration = STEP_ZOOM_DURATION) => {
    if (!dimensions.width) return;
    const from = currentCamera.current;
    const previousTarget = zoomTransition.current?.toZoom ?? from.zoom;
    const toZoom = boundedZoom(previousTarget * factor);
    if (toZoom === previousTarget) return;

    const transition = { from, toZoom, anchor, width: dimensions.width, startTime: performance.now(), duration };
    if (motionPreference.current?.matches || toZoom === from.zoom) {
      updateCamera(() => cameraAtZoom(transition, toZoom));
      return;
    }
    zoomTransition.current = transition;
    scheduleCameraFrame();
  }, [dimensions.width, scheduleCameraFrame, updateCamera]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    function wheel(event: WheelEvent) {
      if (document.activeElement !== canvas || event.ctrlKey || event.metaKey || !canvas) return;
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      zoomAt(Math.exp(-event.deltaY * multiplier * 0.0017), {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
      }, WHEEL_ZOOM_DURATION);
    }
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => canvas.removeEventListener("wheel", wheel);
  }, [zoomAt]);

  useGesture({
    onDrag: ({ delta: [dx, dy], pinching, canceled }) => {
      if (pinching || canceled || !dimensions.width || (dx === 0 && dy === 0)) return;
      updateCamera((previous) => {
        const scale = pixelsPerUnit(dimensions.width, previous.zoom);
        return { ...previous, x: previous.x - dx / scale, y: previous.y + dy / scale };
      });
    },
    onPinch: ({ first, origin, movement: [factor], memo }) => {
      const canvas = canvasRef.current;
      if (!canvas || !dimensions.width) return;
      const rect = canvas.getBoundingClientRect();
      const x = origin[0] - rect.left - rect.width / 2;
      const y = origin[1] - rect.top - rect.height / 2;
      const current = currentCamera.current;
      const scale = pixelsPerUnit(dimensions.width, current.zoom);
      const start = first || !memo ? { zoom: current.zoom, x: current.x + x / scale, y: current.y - y / scale } : memo;
      const zoom = boundedZoom(start.zoom * factor);
      const nextScale = pixelsPerUnit(dimensions.width, zoom);
      updateCamera(() => ({ x: start.x - x / nextScale, y: start.y + y / nextScale, zoom }));
      return start;
    },
  }, { target: canvasRef, drag: { pointer: { keys: false }, filterTaps: true }, pinch: { pinchOnWheel: false } });

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!dimensions.width || event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    const directions: Record<string, [number, number]> = {
      ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    };
    const direction = directions[event.key];
    if (direction) {
      event.preventDefault();
      updateCamera(({ x, y, zoom }) => {
        const step = 36 / pixelsPerUnit(dimensions.width, zoom);
        return { x: x + direction[0] * step, y: y + direction[1] * step, zoom };
      });
    } else if (["+", "=", "-", "0", "Home"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "0" || event.key === "Home") updateCamera(() => DEFAULT_CAMERA);
      else zoomAt(event.key === "-" ? 0.8 : 1.25);
    }
  }

  function handleCursor(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") return;
    const { left, top } = event.currentTarget.getBoundingClientRect();
    setCursor({ x: event.clientX - left, y: event.clientY - top });
  }

  const scale = pixelsPerUnit(dimensions.width, camera.zoom);
  const visibleEquations = useMemo(() => equations.filter((equation) =>
    equation.visible && analyzeExpression(equation.source).kind === "ready",
  ), [equations]);
  const visibleCount = visibleEquations.length;
  const graphReady = dimensions.width > 0 && dimensions.height > 0;
  const cursorX = cursor && scale ? camera.x + (cursor.x - dimensions.width / 2) / scale : undefined;
  const cursorY = cursor && scale ? camera.y - (cursor.y - dimensions.height / 2) / scale : undefined;

  return (
    <section className="graph-panel" aria-labelledby="graph-heading">
      <div className="graph-header">
        <div>
          <h1 id="graph-heading">Cartesian graph</h1>
          <p>{visibleCount} {visibleCount === 1 ? "equation" : "equations"} plotted</p>
        </div>
        <div className="graph-tools" role="group" aria-label="Graph controls">
          <Button size="icon" className="graph-tool" title="Zoom out" aria-label="Zoom out" onClick={() => zoomAt(0.8)} disabled={!dimensions.width || camera.zoom <= MIN_ZOOM}><Minus /></Button>
          <Button size="icon" className="graph-tool" title="Zoom in" aria-label="Zoom in" onClick={() => zoomAt(1.25)} disabled={!dimensions.width || camera.zoom >= MAX_ZOOM}><Plus /></Button>
          <Button size="icon" className="graph-tool reset-view" title="Reset view" aria-label="Reset view" onClick={() => updateCamera(() => DEFAULT_CAMERA)}><Focus /></Button>
          <GraphExportMenu canvasRef={canvasRef} equations={visibleEquations} ready={graphReady} />
        </div>
      </div>
      <p id="graph-instructions" className="sr-only">Drag or use arrow keys to pan. Pinch, use the mouse wheel while focused, or press plus and minus to zoom. Press zero to reset the view.</p>
      <div className="graph-frame">
        <div className="graph-canvas" ref={canvasRef} role="region" aria-label="Interactive graph" aria-describedby="graph-instructions" tabIndex={0}
          data-center-x={camera.x} data-center-y={camera.y} data-zoom={camera.zoom}
          onKeyDown={handleKeys} onPointerDown={(event) => {
            if (event.pointerType === "mouse") event.currentTarget.focus({ preventScroll: true });
          }}
          onPointerMove={handleCursor} onPointerLeave={() => setCursor(undefined)}>
          {graphReady && <GraphCanvas equations={equations} camera={camera} dimensions={dimensions} />}
        </div>
        <div className="graph-footer">
          <span>Radians</span>
          <span className="coordinate-readout" aria-hidden="true"><i>x</i> {cursorX === undefined ? "—" : formatCoordinate(cursorX)} <i>y</i> {cursorY === undefined ? "—" : formatCoordinate(cursorY)}</span>
          <span className="graph-zoom">{Math.round(camera.zoom * 100)}%</span>
        </div>
      </div>
    </section>
  );
}
