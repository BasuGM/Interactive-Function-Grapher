import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function downloadImage(page: Page, format: "PNG" | "SVG", input: "keyboard" | "mouse" | "touch" = "mouse") {
  const trigger = page.getByRole("button", { name: "Export graph" });
  const option = page.getByRole("menuitem", { name: `Download ${format}` });
  if (input === "keyboard") await trigger.press("Enter");
  else if (input === "touch") await trigger.tap();
  else await trigger.click();

  const pending = page.waitForEvent("download");
  if (input === "keyboard") await option.press("Enter");
  else if (input === "touch") await option.tap();
  else await option.click();

  const download = await pending;
  expect(download.suggestedFilename()).toBe(`graphlab-graph.${format.toLowerCase()}`);
  return readFile(await download.path());
}

function readSvg(page: Page, file: Buffer) {
  return page.evaluate((markup) => {
    const svg = new DOMParser().parseFromString(markup, "image/svg+xml").documentElement;
    const graph = svg.querySelector("svg");
    const legend = svg.querySelector('[aria-label="Equations"]');
    return {
      width: Number(svg.getAttribute("width")),
      height: Number(svg.getAttribute("height")),
      viewBox: svg.getAttribute("viewBox"),
      graphViewBox: graph?.getAttribute("viewBox"),
      graphHeight: Number(graph?.getAttribute("height")),
      background: svg.querySelector(":scope > rect")?.getAttribute("fill"),
      gridPatterns: graph?.querySelectorAll("pattern").length ?? 0,
      gridReferences: graph?.querySelectorAll('[fill^="url(#"]').length ?? 0,
      legend: Array.from(legend?.querySelectorAll("text") ?? [], (text) =>
        Array.from(text.querySelectorAll("tspan"), (line) => line.textContent),
      ),
      swatches: Array.from(legend?.querySelectorAll("rect") ?? [], (swatch) => swatch.getAttribute("fill")),
      paths: Array.from(graph?.querySelectorAll("[data-curve]") ?? [], (path) => path.getAttribute("d")),
    };
  }, file.toString("utf8"));
}

function inspectImage(page: Page, file: Buffer, type: string, colors: string[]) {
  return page.evaluate(async ({ base64, type, colors }) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const remaining = new Set(colors.map((color) => Number.parseInt(color.slice(1), 16)));
      for (let index = 0; index < data.length && remaining.size; index += 4) {
        remaining.delete(data[index] * 65536 + data[index + 1] * 256 + data[index + 2]);
      }
      return { width: canvas.width, height: canvas.height, missingColors: Array.from(remaining), alpha: data[3] };
    } finally {
      URL.revokeObjectURL(url);
    }
  }, { base64: file.toString("base64"), type, colors });
}

test("exports the same dark, panned graph and visible equation legend as SVG and PNG @desktop", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Theme/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const second = page.getByRole("article", { name: "Equation 2" });
  await second.getByRole("button", { name: /Color for Equation 2/ }).click();
  await page.getByRole("menuitemradio", { name: "Teal" }).click();
  const additional = ["y = 999999", "y = x", "y = sin("];
  for (const [index, expression] of additional.entries()) {
    await page.getByRole("button", { name: "Add equation" }).click();
    await page.getByRole("textbox", { name: `Equation ${index + 3}` }).fill(expression);
  }
  await page.getByRole("button", { name: "Show Equation 4" }).click();
  await expect(page.getByText("3 equations plotted")).toBeVisible();

  const graph = page.getByRole("region", { name: "Interactive graph" });
  await graph.press("ArrowRight");
  await graph.press("ArrowUp");
  await graph.press("+");
  await expect(graph).toHaveAttribute("data-zoom", "1.25");
  await expect(graph).not.toHaveAttribute("data-center-x", "0");

  const live = await graph.locator("svg").evaluate((svg) => {
    const style = getComputedStyle(svg);
    return {
      viewBox: svg.getAttribute("viewBox"),
      paths: Array.from(svg.querySelectorAll("[data-curve]"), (path) => path.getAttribute("d")),
      background: style.getPropertyValue("--canvas").trim(),
      colors: [0, 2, 1].map((index) => style.getPropertyValue(`--curve-${index}`).trim()),
    };
  });
  expect(live.paths).toHaveLength(2);

  const svg = await downloadImage(page, "SVG", "keyboard");
  const details = await readSvg(page, svg);
  expect(details.graphViewBox).toBe(live.viewBox);
  expect(details.paths).toEqual(live.paths);
  expect(details.legend).toEqual([["y = a*x^2 + b*x + c"], ["y = -0.65*x + 2"], ["y = 999999"]]);
  expect(details.swatches).toEqual(live.colors);
  expect(details.background).toBe(live.background);
  expect(details.gridPatterns).toBe(2);
  expect(details.gridReferences).toBe(2);
  expect(details.viewBox).toBe(`0 0 ${details.width} ${details.height}`);
  expect(details.height).toBeGreaterThan(details.graphHeight);
  expect(svg.toString("utf8").match(/var\(--|url\(["']?https?:/g)).toBeNull();

  const colors = [live.background, ...live.colors];
  const expectedImage = { width: details.width, height: details.height, missingColors: [], alpha: 255 };
  expect(await inspectImage(page, svg, "image/svg+xml", colors)).toEqual(expectedImage);

  const png = await downloadImage(page, "PNG");
  expect(await inspectImage(page, png, "image/png", colors)).toEqual({
    ...expectedImage, width: details.width * 2, height: details.height * 2,
  });
  await testInfo.attach("exported-graph", { body: png, contentType: "image/png" });
});

test("recovers from a failed PNG download @desktop", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Export graph" });
  await expect(trigger).toBeEnabled();
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      HTMLCanvasElement.prototype.toBlob = encode;
      callback(null);
    };
  });
  await trigger.click();
  await page.getByRole("menuitem", { name: "Download PNG" }).click();
  const alert = page.getByRole("group", { name: "Graph controls" }).getByRole("alert");
  await expect(alert).toHaveText("Couldn’t export the graph. Try again.");

  const png = await downloadImage(page, "PNG");
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  await expect(alert).toHaveCount(0);
});

test("wraps long legend entries and exports an empty grid from a narrow touch screen @mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Export graph" });
  await expect(trigger).toBeEnabled();
  expect((await trigger.boundingBox())?.width).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("button", { name: "Show Equation 1" }).tap();
  await page.getByRole("button", { name: "Show Equation 2" }).tap();
  await page.getByRole("button", { name: "Add equation" }).tap();
  const source = `y = ${Array(24).fill("sin(x)").join(" + ")}`;
  await page.getByRole("textbox", { name: "Equation 3" }).fill(source);
  await expect(page.getByText("1 equation plotted")).toBeVisible();

  const wrapped = await readSvg(page, await downloadImage(page, "SVG", "touch"));
  expect(wrapped.legend).toHaveLength(1);
  expect(wrapped.legend[0].length).toBeGreaterThan(1);
  expect(wrapped.legend[0].join("").replace(/\s/g, "")).toBe(source.replace(/\s/g, ""));

  await page.getByRole("button", { name: "Show Equation 3" }).tap();
  await expect(page.getByText("0 equations plotted")).toBeVisible();
  const empty = await readSvg(page, await downloadImage(page, "SVG", "touch"));
  expect(empty.legend).toEqual([]);
  expect(empty.paths).toEqual([]);
  expect(empty.height).toBe(empty.graphHeight);
  expect(empty.gridPatterns).toBe(2);
});

test("limits the longest PNG side while preserving the export aspect ratio @mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const source = `y = ${Array(24).fill("sin(x)").join(" + ")}`;
  await page.addInitScript((expression) => {
    const equations = Array.from({ length: 16 }, (_, index) => ({
      id: `export-${index}`, source: expression, color: index % 6, visible: true, sliders: {},
    }));
    localStorage.setItem("graphlab-workspace", JSON.stringify({ state: { equations, theme: "light" }, version: 1 }));
  }, source);
  await page.goto("/");
  await expect(page.getByText("16 equations plotted")).toBeVisible();

  const svg = await readSvg(page, await downloadImage(page, "SVG", "touch"));
  const png = await downloadImage(page, "PNG", "touch");
  expect(svg.height * 2).toBeGreaterThan(4096);
  expect(png.readUInt32BE(20)).toBe(4096);
  expect(png.readUInt32BE(16)).toBe(Math.round(svg.width * 4096 / svg.height));
});
