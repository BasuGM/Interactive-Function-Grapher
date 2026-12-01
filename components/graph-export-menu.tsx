"use client";

import { Download } from "lucide-react";
import { useRef, useState, type RefObject } from "react";
import { downloadGraph, type GraphExportFormat } from "@/lib/graph-export";
import type { Equation } from "@/lib/workspace";
import { Button } from "./ui/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "./ui/menu";

export function GraphExportMenu({ canvasRef, equations, ready }: {
  canvasRef: RefObject<HTMLDivElement | null>;
  equations: readonly Equation[];
  ready: boolean;
}) {
  const inProgress = useRef(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(false);

  async function exportAs(format: GraphExportFormat) {
    if (inProgress.current) return;
    inProgress.current = true;
    setExporting(true);
    setError(false);
    try {
      const graph = canvasRef.current?.querySelector("svg");
      if (!graph) throw new Error("The graph is still loading.");
      await downloadGraph(graph, equations, format);
    } catch {
      setError(true);
    } finally {
      inProgress.current = false;
      setExporting(false);
    }
  }

  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <Button size="icon" className="graph-tool export-graph" title="Export graph" aria-label="Export graph" aria-busy={exporting} disabled={!ready}>
            <Download />
          </Button>
        </MenuTrigger>
        <MenuContent align="end" aria-label="Export graph">
          <MenuItem disabled={exporting} onSelect={() => void exportAs("png")}>Download PNG</MenuItem>
          <MenuItem disabled={exporting} onSelect={() => void exportAs("svg")}>Download SVG</MenuItem>
        </MenuContent>
      </Menu>
      {error && <p className="graph-export-error" role="alert">Couldn’t export the graph. Try again.</p>}
    </>
  );
}
