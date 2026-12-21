import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Checkbox } from "./checkbox.tsx";

afterEach(cleanup);

it("toggles a checkbox and reports checked changes", () => {
  const onCheckedChange = vi.fn();
  render(<Checkbox aria-label="Accept terms" onCheckedChange={onCheckedChange} />);

  const checkbox = screen.getByRole("checkbox", { name: "Accept terms" });
  expect(checkbox.getAttribute("aria-checked")).toBe("false");

  fireEvent.click(checkbox);
  expect(checkbox.getAttribute("aria-checked")).toBe("true");
  expect(checkbox.getAttribute("data-state")).toBe("checked");
  expect(onCheckedChange).toHaveBeenLastCalledWith(true);

  fireEvent.click(checkbox);
  expect(checkbox.getAttribute("aria-checked")).toBe("false");
  expect(onCheckedChange).toHaveBeenLastCalledWith(false);
});

it("does not toggle when disabled", () => {
  const onCheckedChange = vi.fn();
  render(<Checkbox aria-label="Locked" disabled onCheckedChange={onCheckedChange} />);

  const checkbox = screen.getByRole("checkbox", { name: "Locked" });
  fireEvent.click(checkbox);
  expect(checkbox.getAttribute("aria-checked")).toBe("false");
  expect(onCheckedChange).not.toHaveBeenCalled();
});
