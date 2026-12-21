import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Switch } from "./switch.tsx";

afterEach(cleanup);

it("toggles a switch and reports checked changes", () => {
  const onCheckedChange = vi.fn();
  render(<Switch aria-label="Published" onCheckedChange={onCheckedChange} />);

  const control = screen.getByRole("switch", { name: "Published" });
  expect(control.getAttribute("aria-checked")).toBe("false");

  fireEvent.click(control);
  expect(control.getAttribute("aria-checked")).toBe("true");
  expect(control.getAttribute("data-state")).toBe("checked");
  expect(onCheckedChange).toHaveBeenLastCalledWith(true);

  fireEvent.click(control);
  expect(control.getAttribute("aria-checked")).toBe("false");
  expect(onCheckedChange).toHaveBeenLastCalledWith(false);
});

it("does not toggle when disabled", () => {
  const onCheckedChange = vi.fn();
  render(<Switch aria-label="Locked" disabled onCheckedChange={onCheckedChange} />);

  fireEvent.click(screen.getByRole("switch", { name: "Locked" }));
  expect(onCheckedChange).not.toHaveBeenCalled();
});
