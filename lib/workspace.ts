import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { curveColors, templates, type EquationTemplate } from "./equations";
import { analyzeExpression, MAX_EXPRESSION_LENGTH } from "./expression";
import { makeSlider, rangeSchema, sliderSchema, snapValue, type SliderRange, type SliderSettings } from "./sliders";

export const STORAGE_KEY = "graphlab-workspace";
const themeSchema = z.enum(["system", "light", "dark"]);
export type Theme = z.infer<typeof themeSchema>;

const equationSchema = z.object({
  id: z.string().min(1),
  source: z.string().max(MAX_EXPRESSION_LENGTH),
  color: z.number().int().min(0).max(curveColors.length - 1),
  visible: z.boolean(),
  sliders: z.record(z.string(), sliderSchema),
});

const workspaceSchema = z.object({
  equations: z.array(equationSchema).refine((equations) => new Set(equations.map(({ id }) => id)).size === equations.length),
  theme: themeSchema,
});

export type Equation = z.infer<typeof equationSchema>;
type SavedWorkspace = z.infer<typeof workspaceSchema>;
type Workspace = SavedWorkspace & {
  addEquation: (template?: EquationTemplate) => string;
  deleteEquation: (id: string) => void;
  setSource: (id: string, source: string) => void;
  setVisible: (id: string, visible: boolean) => void;
  setColor: (id: string, color: number) => void;
  setValue: (id: string, name: string, value: number) => void;
  setRange: (id: string, name: string, range: SliderRange) => void;
  resetParameters: (id: string) => void;
  setTheme: (theme: Theme) => void;
};

function reconcileSliders(source: string, previous: Equation["sliders"], values: Record<string, number> = {}) {
  const expression = analyzeExpression(source);
  if (expression.kind !== "ready") return previous;
  return Object.fromEntries(expression.parameters.map((name) => [
    name, Object.hasOwn(previous, name) ? previous[name] : makeSlider(Object.hasOwn(values, name) ? values[name] : 1),
  ]));
}

function initialWorkspace(): SavedWorkspace {
  const starter = templates[1];
  return {
    equations: [
      { id: "quadratic", source: starter.source, color: 0, visible: true, sliders: reconcileSliders(starter.source, {}, starter.values) },
      { id: "line", source: "y = -0.65*x + 2", color: 1, visible: true, sliders: {} },
    ],
    theme: "system",
  };
}

export function validateWorkspace(data: unknown): SavedWorkspace {
  const result = workspaceSchema.safeParse(data);
  if (!result.success) return initialWorkspace();
  return {
    ...result.data,
    equations: result.data.equations.map((equation) => ({
      ...equation,
      sliders: reconcileSliders(equation.source, equation.sliders),
    })),
  };
}

export const useWorkspace = create<Workspace>()(persist((set, get) => {
  function updateEquation(id: string, update: (equation: Equation) => Equation) {
    const equations = get().equations;
    const index = equations.findIndex((equation) => equation.id === id);
    if (index < 0) return;
    const updated = update(equations[index]);
    if (updated !== equations[index]) set({ equations: equations.with(index, updated) });
  }

  function updateSlider(id: string, name: string, update: (slider: SliderSettings) => SliderSettings) {
    updateEquation(id, (equation) => {
      if (!Object.hasOwn(equation.sliders, name)) return equation;
      const slider = equation.sliders[name];
      const updated = update(slider);
      return updated === slider ? equation : { ...equation, sliders: { ...equation.sliders, [name]: updated } };
    });
  }

  return {
    ...initialWorkspace(),
    addEquation(template) {
      const equations = get().equations;
      const usedColors = new Set(equations.map(({ color }) => color));
      const freeColor = curveColors.findIndex((_, index) => !usedColors.has(index));
      const source = template?.source ?? "";
      const id = window.crypto.randomUUID?.() ?? `equation-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      set({ equations: [...equations, {
        id, source, visible: true,
        color: freeColor < 0 ? equations.length % curveColors.length : freeColor,
        sliders: reconcileSliders(source, {}, template?.values),
      }] });
      return id;
    },
    deleteEquation: (id) => set((state) => ({ equations: state.equations.filter((equation) => equation.id !== id) })),
    setSource: (id, source) => updateEquation(id, (equation) => ({
      ...equation, source, sliders: reconcileSliders(source, equation.sliders),
    })),
    setVisible: (id, visible) => updateEquation(id, (equation) => ({ ...equation, visible })),
    setColor: (id, color) => updateEquation(id, (equation) => ({ ...equation, color })),
    setValue: (id, name, value) => {
      if (!Number.isFinite(value)) return;
      updateSlider(id, name, (slider) => {
        const snapped = snapValue(value, slider);
        return snapped === slider.value ? slider : { ...slider, value: snapped };
      });
    },
    setRange: (id, name, range) => {
      if (!rangeSchema.safeParse(range).success) return;
      updateSlider(id, name, (slider) => ({ ...slider, ...range, value: snapValue(slider.value, range) }));
    },
    resetParameters: (id) => updateEquation(id, (equation) => ({
      ...equation,
      sliders: Object.fromEntries(Object.entries(equation.sliders).map(([name, slider]) => [
        name, { ...slider, value: snapValue(slider.initial, slider) },
      ])),
    })),
    setTheme: (theme) => set({ theme }),
  };
}, {
  name: STORAGE_KEY,
  version: 1,
  skipHydration: true,
  storage: createJSONStorage(() => ({
    getItem(name) {
      try { return window.localStorage.getItem(name); } catch { return null; }
    },
    setItem(name, value) {
      try { window.localStorage.setItem(name, value); } catch { /* Keep the workspace in memory. */ }
    },
    removeItem(name) {
      try { window.localStorage.removeItem(name); } catch { /* Storage can be disabled. */ }
    },
  })),
  partialize: ({ equations, theme }) => ({ equations, theme }),
  merge: (saved, current) => ({ ...current, ...validateWorkspace(saved) }),
}));
