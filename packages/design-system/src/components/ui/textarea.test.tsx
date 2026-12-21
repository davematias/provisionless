import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Textarea } from "./textarea.tsx";

afterEach(cleanup);

it("renders a textarea and forwards props", () => {
  render(<Textarea aria-label="Notes" placeholder="Write a note" defaultValue="Hello" />);

  const textarea = screen.getByLabelText("Notes") as HTMLTextAreaElement;
  expect(textarea.getAttribute("data-slot")).toBe("textarea");
  expect(textarea.getAttribute("placeholder")).toBe("Write a note");
  expect(textarea.value).toBe("Hello");
  expect(textarea.className).toContain("border-input");
});
