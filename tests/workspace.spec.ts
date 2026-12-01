import { expect, test } from "@playwright/test";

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

test("pans and pinches by touch while the equation editor remains reachable @mobile", async ({ context, page }) => {
  await page.goto("/");
  const graph = page.getByRole("region", { name: "Interactive graph" });
  await expect(graph.locator("svg").first()).toBeVisible();
  const box = (await graph.boundingBox())!;
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  const client = await context.newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 56, y: y + 23 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(graph).not.toHaveAttribute("data-center-x", "0");
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x - 28, y, id: 0 }, { x: x + 28, y, id: 1 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - 60, y, id: 0 }, { x: x + 60, y, id: 1 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(graph).not.toHaveAttribute("data-zoom", "1");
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
