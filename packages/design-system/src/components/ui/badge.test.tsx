import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Badge } from "./badge.tsx";

afterEach(cleanup);

it("renders badge labels with the default and variant styles", () => {
  const { rerender } = render(<Badge>Published</Badge>);
  const badge = screen.getByText("Published");
  expect(badge.getAttribute("data-slot")).toBe("badge");
  expect(badge.className).toContain("bg-primary");

  rerender(<Badge variant="destructive">Failed</Badge>);
  expect(screen.getByText("Failed").className).toContain("bg-destructive");

  rerender(<Badge variant="outline">Draft</Badge>);
  expect(screen.getByText("Draft").className).toContain("text-foreground");
});
