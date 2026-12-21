import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Separator } from "./separator.tsx";

afterEach(cleanup);

it("renders a decorative separator by default and a semantic one when requested", () => {
  const { rerender, container } = render(<Separator />);
  expect(container.querySelector('[data-slot="separator"]')).not.toBeNull();
  expect(screen.queryByRole("separator")).toBeNull();

  rerender(<Separator decorative={false} orientation="vertical" />);
  const separator = screen.getByRole("separator");
  expect(separator.getAttribute("data-orientation")).toBe("vertical");
  expect(separator.className).toContain("data-[orientation=vertical]:w-px");
});
