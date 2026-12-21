import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Toggle } from "./toggle.tsx";

afterEach(cleanup);

it("toggles its pressed state and applies variants", () => {
  const onPressedChange = vi.fn();
  render(
    <Toggle aria-label="Bold" variant="outline" size="sm" onPressedChange={onPressedChange}>
      B
    </Toggle>,
  );

  const toggle = screen.getByRole("button", { name: "Bold" });
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  expect(toggle.className).toContain("border-input");
  expect(toggle.className).toContain("h-8");

  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(toggle.getAttribute("data-state")).toBe("on");
  expect(onPressedChange).toHaveBeenCalledWith(true);
});
