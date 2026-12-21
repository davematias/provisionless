import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Container } from "./container.tsx";

afterEach(cleanup);

it("renders children in a centered constrained container", () => {
  render(<Container className="custom">Content</Container>);

  const container = screen.getByText("Content");
  expect(container.getAttribute("data-slot")).toBe("container");
  expect(container.className).toContain("mx-auto");
  expect(container.className).toContain("max-w-6xl");
  expect(container.className).toContain("custom");
});
