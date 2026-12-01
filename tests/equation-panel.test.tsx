// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, it, expect } from "vitest";
import { EquationPanel } from "../components/equation-panel";
import { useWorkspace } from "../lib/workspace";

beforeEach(() => {
  localStorage.clear();
  useWorkspace.setState(useWorkspace.getInitialState(), true);
});

afterEach(cleanup);

it("creates three labeled sliders and keeps matching parameter names independent", async () => {
  const user = userEvent.setup();
  render(<EquationPanel />);
  const first = within(screen.getByRole("article", { name: "Equation 1" }));
  const second = within(screen.getByRole("article", { name: "Equation 2" }));
  fireEvent.change(first.getByRole("textbox"), { target: { value: "y = a*x^2 + b*x + c" } });
  fireEvent.change(second.getByRole("textbox"), { target: { value: "y = a*x" } });
  expect(first.getAllByRole("slider")).toHaveLength(3);
  for (const name of ["a", "b", "c"]) expect(first.getByRole("slider", { name: `${name} parameter for Equation 1` })).toBeVisible();
  const value = first.getByRole("spinbutton", { name: "a value for Equation 1" });
  fireEvent.change(value, { target: { value: "3.4" } });
  expect(second.getByRole("slider")).toHaveValue("1");

  fireEvent.change(first.getByRole("textbox"), { target: { value: "y = a*" } });
  expect(first.getByRole("status")).toHaveTextContent(/operand/);
  fireEvent.change(first.getByRole("textbox"), { target: { value: "y = a*x^2 + b*x + c" } });
  expect(first.queryByRole("status")).toBeNull();
  expect(first.getByRole("slider", { name: "a parameter for Equation 1" })).toHaveValue("3.4");
  await user.click(first.getByRole("button", { name: "Reset parameters for Equation 1" }));
  expect(first.getByRole("slider", { name: "a parameter for Equation 1" })).toHaveValue("0.5");
});

it("changes visibility and color, validates slider bounds, adds a template, and deletes an equation", async () => {
  const user = userEvent.setup();
  render(<EquationPanel />);
  const first = within(screen.getByRole("article", { name: "Equation 1" }));
  const visibility = first.getByRole("button", { name: "Show Equation 1" });
  await user.click(visibility);
  expect(visibility).toHaveAttribute("aria-pressed", "false");

  await user.click(first.getByRole("button", { name: "Color for Equation 1, Blue" }));
  await user.click(screen.getByRole("menuitemradio", { name: "Teal" }));
  expect(first.getByRole("button", { name: "Color for Equation 1, Teal" })).toBeVisible();

  await user.click(first.getByRole("button", { name: "Configure a range for Equation 1" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByRole("spinbutton", { name: "Minimum" }), { target: { value: "15" } });
  await user.click(dialog.getByRole("button", { name: "Apply range" }));
  expect(dialog.getByRole("alert")).toBeVisible();
  fireEvent.change(dialog.getByRole("spinbutton", { name: "Minimum" }), { target: { value: "-5" } });
  await user.click(dialog.getByRole("button", { name: "Apply range" }));
  expect(first.getByRole("slider", { name: "a parameter for Equation 1" })).toHaveAttribute("min", "-5");

  await user.click(screen.getByRole("button", { name: "Templates" }));
  await user.click(screen.getByRole("menuitem", { name: /Trigonometric/ }));
  expect(screen.getByRole("textbox", { name: "Equation 3" })).toHaveValue("y = a*sin(b*x)");
  await user.click(first.getByRole("button", { name: "Delete Equation 1" }));
  expect(screen.getAllByRole("article")).toHaveLength(2);
});
