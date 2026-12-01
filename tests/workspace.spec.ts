import { expect, test, type Locator, type Page } from "@playwright/test";

async function openGraphWithPausedClock(page: Page) {
  await page.clock.install();
  await page.goto("/");
  const graph = page.getByRole("region", { name: "Interactive graph" });
  await expect(graph.locator("svg").first()).toBeVisible();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));
  return graph;
}

function readCamera(graph: Locator) {
  return graph.evaluate(({ dataset }) => ({
    x: Number(dataset.centerX),
    y: Number(dataset.centerY),
    zoom: Number(dataset.zoom),
  }));
}

test("plots live updates, isolates invalid edits, and restores the equation settings @desktop", async ({ page }) => {
  await page.goto("/");
  const first = page.getByRole("article", { name: "Equation 1" });
  const curve = page.locator('[data-curve="quadratic"]');
  await expect(curve).toBeVisible();
  const original = await curve.getAttribute("d");
  await first.getByRole("slider", { name: "a parameter for Equation 1" }).press("ArrowRight");
  await expect(curve).not.toHaveAttribute("d", original!);

  const input = first.getByRole("textbox");
  await input.fill("y = a*");
  await expect(first.getByRole("status")).toBeVisible();
  await expect(curve).toHaveCount(0);
  await expect(page.locator('[data-curve="line"]')).toBeVisible();
  await input.fill("y = a*x^2 + b*x + c");
  await expect(curve).toBeVisible();
  await expect(first.getByRole("spinbutton", { name: "a value for Equation 1" })).toHaveValue("0.6");

  await first.getByRole("button", { name: "Configure a range for Equation 1" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Minimum").fill("-4");
  await dialog.getByRole("button", { name: "Apply range" }).click();
  await first.getByRole("button", { name: "Color for Equation 1, Blue" }).click();
  await page.getByRole("menuitemradio", { name: "Violet" }).click();
  await page.getByRole("button", { name: "Show Equation 2" }).click();
  await page.getByRole("button", { name: /Theme/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(first.getByRole("button", { name: "Color for Equation 1, Violet" })).toBeVisible();
  await expect(first.getByRole("slider", { name: "a parameter for Equation 1" })).toHaveAttribute("min", "-4");
  await expect(first.getByRole("spinbutton", { name: "a value for Equation 1" })).toHaveValue("0.6");
  await expect(page.locator('[data-curve="line"]')).toHaveCount(0);
});

test("pans, zooms, and resets the same viewport with keyboard, wheel, drag, and toolbar @desktop", async ({ page }) => {
  await page.goto("/");
  const graph = page.getByRole("region", { name: "Interactive graph" });
  await expect(graph.locator("svg").first()).toBeVisible();
  const box = (await graph.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2 + 60, { steps: 8 });
  await page.mouse.up();
  await expect(graph).not.toHaveAttribute("data-center-x", "0");
  await page.mouse.wheel(0, -150);
  await expect(graph).not.toHaveAttribute("data-zoom", "1");

  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(graph).toHaveAttribute("data-center-x", "0");
  await expect(graph).toHaveAttribute("data-zoom", "1");
  await graph.press("ArrowUp");
  await expect(graph).not.toHaveAttribute("data-center-y", "0");
  await graph.press("+");
  await expect(graph).toHaveAttribute("data-zoom", "1.25");
  await graph.press("0");
  await expect(graph).toHaveAttribute("data-center-y", "0");
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(graph).toHaveAttribute("data-zoom", "0.8");
});

test("eases repeated toolbar zoom in and keyboard zoom out @desktop", async ({ page }) => {
  const graph = await openGraphWithPausedClock(page);
  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  const curve = graph.locator('[data-curve="quadratic"]');
  const initialPath = await curve.getAttribute("d");

  await zoomIn.dispatchEvent("click");
  await zoomIn.dispatchEvent("click");
  await expect(graph).toHaveAttribute("data-zoom", "1");
  await page.clock.runFor(48);
  const duringZoomIn = await readCamera(graph);
  expect(duringZoomIn.zoom).toBeGreaterThan(1);
  expect(duringZoomIn.zoom).toBeLessThan(1.5625);
  expect(duringZoomIn).toMatchObject({ x: 0, y: 0 });
  await expect(curve).not.toHaveAttribute("d", initialPath!);
  await expect(page.locator(".graph-zoom")).toHaveText(`${Math.round(duringZoomIn.zoom * 100)}%`);
  await page.clock.runFor(160);
  await expect(graph).toHaveAttribute("data-zoom", "1.5625");

  await graph.press("-");
  await page.clock.runFor(48);
  const duringZoomOut = await readCamera(graph);
  expect(duringZoomOut.zoom).toBeLessThan(1.5625);
  expect(duringZoomOut.zoom).toBeGreaterThan(1.25);
  await page.clock.runFor(160);
  await expect(graph).toHaveAttribute("data-zoom", "1.25");
});

test("holds the wheel anchor and interrupts zoom on pan or reset @desktop", async ({ page }) => {
  const graph = await openGraphWithPausedClock(page);
  const box = (await graph.boundingBox())!;
  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  const clientX = Math.round(centerX + 137);
  const clientY = Math.round(centerY - 91);
  const offsetX = clientX - centerX;
  const offsetY = clientY - centerY;
  const scale = Math.min(56, box.width / 12);
  const wheelTarget = Math.exp(150 * 0.0017);

  await graph.focus();
  await graph.dispatchEvent("wheel", { clientX, clientY, deltaY: -150 });
  await page.clock.runFor(32);
  const duringWheel = await readCamera(graph);
  expect(duringWheel.zoom).toBeGreaterThan(1);
  expect(duringWheel.zoom).toBeLessThan(wheelTarget);
  await page.clock.runFor(88);
  const afterWheel = await readCamera(graph);
  for (const camera of [duringWheel, afterWheel]) {
    expect(camera.x + offsetX / (scale * camera.zoom)).toBeCloseTo(offsetX / scale, 8);
    expect(camera.y - offsetY / (scale * camera.zoom)).toBeCloseTo(-offsetY / scale, 8);
  }
  expect(afterWheel.zoom).toBeCloseTo(wheelTarget, 10);

  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  await zoomIn.dispatchEvent("click");
  await page.clock.runFor(48);
  const beforePan = await readCamera(graph);
  await graph.press("ArrowUp");
  await page.clock.runFor(220);
  const afterPan = await readCamera(graph);
  expect(afterPan.zoom).toBe(beforePan.zoom);
  expect(afterPan.y - beforePan.y).toBeCloseTo(36 / (scale * beforePan.zoom), 10);

  await zoomIn.dispatchEvent("click");
  await page.clock.runFor(48);
  await page.getByRole("button", { name: "Reset view" }).dispatchEvent("click");
  await page.clock.runFor(20);
  expect(await readCamera(graph)).toEqual({ x: 0, y: 0, zoom: 1 });
  await page.clock.runFor(200);
  expect(await readCamera(graph)).toEqual({ x: 0, y: 0, zoom: 1 });
});

test("applies zoom in one frame with reduced motion and clamps wheel input @desktop", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const graph = await openGraphWithPausedClock(page);
  await page.getByRole("button", { name: "Zoom in" }).dispatchEvent("click");
  await page.clock.runFor(20);
  expect((await readCamera(graph)).zoom).toBe(1.25);

  await graph.focus();
  const { x, y, width, height } = (await graph.boundingBox())!;
  const wheel = { clientX: x + width / 2, clientY: y + height / 2 };
  await graph.dispatchEvent("wheel", { ...wheel, deltaY: -10000 });
  await page.clock.runFor(20);
  expect((await readCamera(graph)).zoom).toBe(32);
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeDisabled();
  await graph.dispatchEvent("wheel", { ...wheel, deltaY: 10000 });
  await page.clock.runFor(20);
  expect((await readCamera(graph)).zoom).toBe(0.08);
  await expect(page.getByRole("button", { name: "Zoom out" })).toBeDisabled();
});

test("pans and pinches by touch while the equation editor remains reachable @mobile", async ({ context, page }) => {
  const graph = await openGraphWithPausedClock(page);
  const box = (await graph.boundingBox())!;
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  const client = await context.newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 56, y: y + 23 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.clock.runFor(20);
  await expect(graph).not.toHaveAttribute("data-center-x", "0");

  await page.getByRole("button", { name: "Zoom in" }).dispatchEvent("click");
  await page.clock.runFor(48);
  const beforePinch = (await readCamera(graph)).zoom;
  expect(beforePinch).toBeGreaterThan(1);
  expect(beforePinch).toBeLessThan(1.25);
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x - 28, y, id: 0 }, { x: x + 28, y, id: 1 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - 60, y, id: 0 }, { x: x + 60, y, id: 1 }] });
  await page.clock.runFor(20);
  const duringPinch = (await readCamera(graph)).zoom;
  expect(duringPinch / beforePinch).toBeCloseTo(120 / 56, 2);
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.clock.runFor(200);
  expect((await readCamera(graph)).zoom).toBe(duringPinch);
  await page.clock.resume();
  await page.getByRole("button", { name: "Reset view" }).tap();
  await expect(graph).toHaveAttribute("data-zoom", "1");
  await page.getByRole("button", { name: "Add equation" }).tap();
  await expect(page.getByRole("textbox", { name: "Equation 3" })).toBeFocused();
  await expect(graph).toBeInViewport();
});

test("renders readable light and dark workspaces without horizontal overflow", async ({ page }, testInfo) => {
  const errs: string[] = [];
  page.on("pageerror", (error) => errs.push(error.message));
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator('[data-curve="quadratic"]')).toBeVisible();
  const checkOverflow = () => page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth);
  expect(await checkOverflow()).toBe(true);
  const equation = page.getByRole("textbox", { name: "Equation 1" });
  expect(await equation.evaluate((node) => getComputedStyle(node).borderRadius)).toBe("2px");
  await page.screenshot({ path: testInfo.outputPath("light.png"), animations: "disabled" });
  await page.getByRole("button", { name: /Theme/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await checkOverflow()).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("dark.png"), animations: "disabled" });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("button", { name: /Theme/ }).click();
  await page.getByRole("menuitemradio", { name: "System" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  expect(errs).toEqual([]);
});
