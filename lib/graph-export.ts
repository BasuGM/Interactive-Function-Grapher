import type { Equation } from "./workspace";

const SVG_NS = "http://www.w3.org/2000/svg";
const LEGEND_PADDING = 16;
const SWATCH_SIZE = 10;
const LEGEND_TEXT_X = LEGEND_PADDING + SWATCH_SIZE + 10;
const LEGEND_FONT_SIZE = 14;
const LEGEND_LINE_HEIGHT = 20;
const LEGEND_ROW_GAP = 8;
const PNG_MAX_SIDE = 4096;
const paintProperties = [
  "fill", "fill-opacity", "stroke", "stroke-opacity", "stroke-width", "stroke-linecap",
  "stroke-linejoin", "stroke-dasharray", "paint-order", "opacity", "font-size", "font-style", "font-weight",
];

export type GraphExportFormat = "png" | "svg";
type LegendEquation = Pick<Equation, "source" | "color">;

function svgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

function cloneGraph(graph: SVGSVGElement) {
  const clone = graph.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute("style");
  clone.setAttribute("overflow", "hidden");

  const selector = "g, line, path, rect, text";
  const originals = graph.querySelectorAll<SVGElement>(selector);
  const copies = clone.querySelectorAll<SVGElement>(selector);
  originals.forEach((original, index) => {
    const copy = copies[index];
    const style = getComputedStyle(original);
    for (const property of paintProperties) {
      // The Cartesian grid uses local pattern IDs that must survive serialization.
      if (original.getAttribute(property)?.startsWith("url(#")) continue;
      const value = style.getPropertyValue(property);
      if (value) {
        copy.style.removeProperty(property);
        copy.setAttribute(property, value);
      }
    }
    if (!copy.style.length) copy.removeAttribute("style");
  });
  return clone;
}

function wrapEquation(source: string, columns: number) {
  let remaining = source.trim().replace(/\s+/g, " ");
  const lines: string[] = [];
  while (remaining.length > columns) {
    const space = remaining.lastIndexOf(" ", columns);
    const end = space > 0 ? space : columns;
    lines.push(remaining.slice(0, end));
    remaining = remaining.slice(end).trimStart();
  }
  if (remaining) lines.push(remaining);
  return lines;
}

function captureGraph(graph: SVGSVGElement, equations: readonly LegendEquation[]) {
  const width = Number(graph.getAttribute("width"));
  const graphHeight = Number(graph.getAttribute("height"));
  if (!(width > 0 && graphHeight > 0 && Number.isFinite(width) && Number.isFinite(graphHeight))) {
    throw new Error("The graph has no exportable viewport.");
  }

  const style = getComputedStyle(graph);
  const ink = style.getPropertyValue("--ink").trim();
  const background = style.getPropertyValue("--canvas").trim();
  const columns = Math.max(1, Math.floor((width - LEGEND_TEXT_X - LEGEND_PADDING) / (LEGEND_FONT_SIZE * 0.65)));
  const rows = equations.map(({ source, color }) => ({
    lines: wrapEquation(source, columns),
    color: style.getPropertyValue(`--curve-${color}`).trim(),
  }));
  const svg = svgElement("svg", { "font-family": "monospace" });
  const title = svgElement("title");
  title.textContent = "GraphLab graph";
  const backdrop = svgElement("rect", { width, fill: background });
  svg.append(title, backdrop, cloneGraph(graph));

  let height = graphHeight;
  if (rows.length > 0) {
    const legend = svgElement("g", { "aria-label": "Equations", fill: ink, "font-size": LEGEND_FONT_SIZE });
    legend.append(svgElement("line", {
      x1: LEGEND_PADDING, x2: width - LEGEND_PADDING, y1: graphHeight, y2: graphHeight,
      stroke: style.getPropertyValue("--line").trim(),
    }));
    let top = graphHeight + LEGEND_PADDING;
    for (const { lines, color } of rows) {
      const y = top + LEGEND_FONT_SIZE;
      const text = svgElement("text");
      for (const [index, line] of lines.entries()) {
        const span = svgElement("tspan", { x: LEGEND_TEXT_X, y: y + index * LEGEND_LINE_HEIGHT });
        span.textContent = line;
        text.append(span);
      }
      legend.append(svgElement("rect", {
        x: LEGEND_PADDING, y: top + 4, width: SWATCH_SIZE, height: SWATCH_SIZE, rx: 1, fill: color,
      }), text);
      top += lines.length * LEGEND_LINE_HEIGHT + LEGEND_ROW_GAP;
    }
    svg.append(legend);
    height = top + LEGEND_PADDING - LEGEND_ROW_GAP;
  }

  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  backdrop.setAttribute("height", String(height));
  const markup = new XMLSerializer().serializeToString(svg);
  return { blob: new Blob([markup], { type: "image/svg+xml;charset=utf-8" }), width, height };
}

async function rasterize({ blob, width, height }: ReturnType<typeof captureGraph>) {
  const scale = Math.min(2, PNG_MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create an export canvas.");

  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((png) => {
        if (png) resolve(png);
        else reject(new Error("Could not encode the graph as PNG."));
      }, "image/png");
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadGraph(
  graph: SVGSVGElement,
  equations: readonly LegendEquation[],
  format: GraphExportFormat,
) {
  const snapshot = captureGraph(graph, equations);
  const file = format === "svg" ? snapshot.blob : await rasterize(snapshot);
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `graphlab-graph.${format}`;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
