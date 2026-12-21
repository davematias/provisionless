import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { Label } from "./label.tsx";
import { MarkdownEditor, type MarkdownEditorProps } from "./markdown-editor.tsx";

afterEach(cleanup);

function ControlledMarkdownEditor({
  initialValue = "",
  ...props
}: Omit<MarkdownEditorProps, "value" | "onChange"> & { initialValue?: string }) {
  const [value, setValue] = useState(initialValue);
  return (
    <>
      <MarkdownEditor {...props} value={value} onChange={setValue} />
      <output data-testid="value">{value}</output>
    </>
  );
}

function markdownValue(): string {
  return screen.getByTestId("value").textContent ?? "";
}

describe("MarkdownEditor", () => {
  it("associates an external label and updates the controlled value while typing", () => {
    render(
      <>
        <Label htmlFor="body">Body</Label>
        <ControlledMarkdownEditor id="body" />
      </>,
    );

    const textarea = screen.getByLabelText("Body") as HTMLTextAreaElement;
    expect(textarea.value).toBe("");

    fireEvent.change(textarea, { target: { value: "Line one\nLine two" } });
    expect(textarea.value).toBe("Line one\nLine two");
    expect(markdownValue()).toBe("Line one\nLine two");
  });

  it("shows invalid, disabled, and read-only states", () => {
    const { rerender } = render(<MarkdownEditor aria-label="Body" invalid />);
    const invalidTextarea = screen.getByLabelText("Body");
    expect(invalidTextarea.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("toolbar", { name: "Markdown formatting" })).toBeDefined();

    rerender(<MarkdownEditor aria-label="Body" disabled />);
    const disabledTextarea = screen.getByLabelText("Body") as HTMLTextAreaElement;
    expect(disabledTextarea.disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Bold" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Preview" }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    rerender(<MarkdownEditor aria-label="Body" readOnly value="Read only" />);
    const readOnlyTextarea = screen.getByLabelText("Body") as HTMLTextAreaElement;
    expect(readOnlyTextarea.readOnly).toBe(true);
    expect((screen.getByRole("button", { name: "Bold" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Preview" }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it("applies bold, italic, and link formatting to the selection", () => {
    render(<ControlledMarkdownEditor aria-label="Body" initialValue="Hello" />);
    const textarea = screen.getByLabelText("Body") as HTMLTextAreaElement;

    function applyToSelection(label: string) {
      fireEvent.change(textarea, { target: { value: "Hello" } });
      textarea.focus();
      textarea.setSelectionRange(0, 5);
      fireEvent.click(screen.getByRole("button", { name: label }));
    }

    applyToSelection("Bold");
    expect(markdownValue()).toBe("**Hello**");

    applyToSelection("Italic");
    expect(markdownValue()).toBe("*Hello*");

    applyToSelection("Link");
    expect(markdownValue()).toBe("[Hello](url)");
    expect(textarea.selectionStart).toBe(8);
    expect(textarea.selectionEnd).toBe(11);
  });

  it("applies heading, bulleted list, and numbered list actions to lines", () => {
    render(<ControlledMarkdownEditor aria-label="Body" initialValue="Title" />);
    const textarea = screen.getByLabelText("Body") as HTMLTextAreaElement;

    fireEvent.click(screen.getByRole("button", { name: "Heading" }));
    expect(markdownValue()).toBe("## Title");

    fireEvent.change(textarea, { target: { value: "One\nTwo" } });
    textarea.setSelectionRange(0, 7);
    fireEvent.click(screen.getByRole("button", { name: "Bulleted list" }));
    expect(markdownValue()).toBe("- One\n- Two");

    fireEvent.change(textarea, { target: { value: "First\nSecond" } });
    textarea.setSelectionRange(0, 12);
    fireEvent.click(screen.getByRole("button", { name: "Numbered list" }));
    expect(markdownValue()).toBe("1. First\n2. Second");
  });

  it("renders a safe Markdown preview without executing raw HTML or unsafe links", () => {
    const content = [
      "## Title",
      "",
      "Some **bold** and *italic* text with a [link](https://example.com) and [bad](javascript:alert(1)).",
      "",
      "- One",
      "- Two",
      "",
      "1. First",
      "2. Second",
      "",
      "<script>window.__markdownXss = true</script>",
      '<img src=x onerror="window.__markdownXss = true" />',
    ].join("\n");

    render(<ControlledMarkdownEditor aria-label="Body" initialValue={content} />);
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));

    expect(screen.queryByLabelText("Body")).toBeNull();
    const preview = screen.getByRole("region", { name: "Markdown preview" });

    expect(within(preview).getByRole("heading", { name: "Title" }).tagName).toBe("H2");
    expect(within(preview).getByText("bold").tagName).toBe("STRONG");
    expect(within(preview).getByText("italic").tagName).toBe("EM");
    const anchors = Array.from(preview.querySelectorAll("a"));
    expect(anchors.find((anchor) => anchor.textContent === "link")?.getAttribute("href")).toBe(
      "https://example.com",
    );
    const badLink = anchors.find((anchor) => anchor.textContent === "bad");
    expect(badLink).toBeDefined();
    expect(badLink?.getAttribute("href") ?? "").not.toContain("javascript:");

    const lists = within(preview).getAllByRole("list");
    expect(lists[0]?.tagName).toBe("UL");
    expect(lists[1]?.tagName).toBe("OL");
    expect(within(preview).getAllByRole("listitem")).toHaveLength(4);

    expect(preview.querySelector("script")).toBeNull();
    expect(preview.querySelector("img")).toBeNull();
    expect((window as unknown as { __markdownXss?: boolean }).__markdownXss).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Body").tagName).toBe("TEXTAREA");
  });

  it("shows an empty preview message when there is no content", () => {
    render(<ControlledMarkdownEditor aria-label="Body" />);

    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByText("Nothing to preview.")).toBeDefined();
    expect((screen.getByRole("button", { name: "Bold" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
