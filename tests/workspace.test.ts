// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { makeSlider, rangeSchema, snapValue } from "../lib/sliders";
import { STORAGE_KEY, useWorkspace, validateWorkspace } from "../lib/workspace";

beforeEach(() => {
  localStorage.clear();
  useWorkspace.setState(useWorkspace.getInitialState(), true);
});

describe("slider settings", () => {
  it("clamps and snaps to increments anchored to the lower bound", () => {
    const bounds = { min: 0.1, max: 1, step: 0.2 };
    expect(snapValue(0.64, bounds)).toBe(0.7);
    expect(snapValue(100, bounds)).toBe(0.9);
    expect(snapValue(-100, bounds)).toBe(0.1);
    expect(rangeSchema.safeParse({ min: 1, max: 1.2, step: 0.2 }).success).toBe(true);
    expect(rangeSchema.safeParse({ min: 1, max: 2, step: 1.01 }).success).toBe(false);
  });

  it("retains values through invalid and empty edits and resets within the configured range", () => {
    const store = useWorkspace.getState();
    const id = "quadratic";
    store.setRange(id, "a", { min: 2, max: 6, step: 0.4 });
    store.setValue(id, "a", 3.6);
    store.setSource(id, "");
    store.setSource(id, "y = a*");
    store.setSource(id, "y = a*x");
    expect(useWorkspace.getState().equations[0].sliders).toEqual({ a: { min: 2, max: 6, step: 0.4, value: 3.6, initial: 0.5 } });
    store.resetParameters(id);
    expect(useWorkspace.getState().equations[0].sliders.a.value).toBe(2);
  });
});

describe("workspace storage", () => {
  it("recovers defaults from invalid storage and honors an intentionally empty workspace", async () => {
    localStorage.setItem(STORAGE_KEY, "invalid json");
    await useWorkspace.persist.rehydrate();
    expect(useWorkspace.getState().equations).toHaveLength(2);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { equations: [], theme: "dark" }, version: 1 }));
    await useWorkspace.persist.rehydrate();
    expect(useWorkspace.getState()).toMatchObject({ equations: [], theme: "dark" });
  });

  it("restores slider settings and reconciles parameters from a stored valid equation", () => {
    const workspace = validateWorkspace({
      theme: "system",
      equations: [{ id: "past", source: "x*a+b", sliders: { a: makeSlider(2), c: makeSlider() }, color: 2, visible: true }],
    });
    expect(workspace.equations[0].sliders).toEqual({ a: makeSlider(2), b: makeSlider() });
    expect(validateWorkspace({ theme: "system", equations: [null] }).equations).toHaveLength(2);
  });
});
