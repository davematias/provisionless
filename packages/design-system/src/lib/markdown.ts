export type MarkdownFormat =
  | "heading"
  | "bold"
  | "italic"
  | "link"
  | "bullet-list"
  | "ordered-list";

export interface MarkdownEditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

function clampSelection(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): [number, number] {
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));
  return [start, end];
}

function wrapSelection(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  before: string,
  after: string,
  placeholder: string,
): MarkdownEditResult {
  const [start, end] = clampSelection(value, selectionStart, selectionEnd);
  const selected = value.slice(start, end);
  const content = selected === "" ? placeholder : selected;
  const replacement = `${before}${content}${after}`;
  return {
    value: `${value.slice(0, start)}${replacement}${value.slice(end)}`,
    selectionStart: start + before.length,
    selectionEnd: start + before.length + content.length,
  };
}

interface LineBlock {
  lineStart: number;
  lineEnd: number;
  lines: string[];
}

function selectedLineBlock(value: string, selectionStart: number, selectionEnd: number): LineBlock {
  const [start, end] = clampSelection(value, selectionStart, selectionEnd);
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const lastSelected = end > start ? end - 1 : start;
  const nextNewline = value.indexOf("\n", lastSelected);
  const lineEnd = nextNewline === -1 ? value.length : nextNewline;
  return { lineStart, lineEnd, lines: value.slice(lineStart, lineEnd).split("\n") };
}

function transformLines(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  transform: (lines: string[]) => string[],
): MarkdownEditResult {
  const { lineStart, lineEnd, lines } = selectedLineBlock(value, selectionStart, selectionEnd);
  const nextBlock = transform(lines).join("\n");
  const caret = lineStart + nextBlock.length;
  return {
    value: `${value.slice(0, lineStart)}${nextBlock}${value.slice(lineEnd)}`,
    selectionStart: caret,
    selectionEnd: caret,
  };
}

const HEADING_PATTERN = /^#{1,6}\s+/;
const BULLET_PATTERN = /^[-*+]\s+/;
const ORDERED_PATTERN = /^\d+\.\s+/;

/**
 * Applies a Markdown formatting action to a text value around the current selection and returns
 * the new value plus the selection to restore in the textarea.
 */
export function applyMarkdownFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: MarkdownFormat,
): MarkdownEditResult {
  switch (format) {
    case "bold":
      return wrapSelection(value, selectionStart, selectionEnd, "**", "**", "bold text");
    case "italic":
      return wrapSelection(value, selectionStart, selectionEnd, "*", "*", "italic text");
    case "link": {
      const [start, end] = clampSelection(value, selectionStart, selectionEnd);
      const selected = value.slice(start, end);
      const content = selected === "" ? "link text" : selected;
      const replacement = `[${content}](url)`;
      const nextValue = `${value.slice(0, start)}${replacement}${value.slice(end)}`;
      if (selected === "") {
        // Select the placeholder text so the user can name the link.
        return {
          value: nextValue,
          selectionStart: start + 1,
          selectionEnd: start + 1 + content.length,
        };
      }
      // Select the placeholder URL so the user can paste the target.
      const urlStart = start + 1 + content.length + 2;
      return { value: nextValue, selectionStart: urlStart, selectionEnd: urlStart + 3 };
    }
    case "heading":
      return transformLines(value, selectionStart, selectionEnd, (lines) => {
        const allHeadings = lines.every((line) => HEADING_PATTERN.test(line));
        if (allHeadings) {
          return lines.map((line) => line.replace(HEADING_PATTERN, ""));
        }
        return lines.map((line) => {
          const stripped = line.replace(HEADING_PATTERN, "");
          return stripped === "" ? "## " : `## ${stripped}`;
        });
      });
    case "bullet-list":
      return transformLines(value, selectionStart, selectionEnd, (lines) => {
        const allBullets = lines.every((line) => BULLET_PATTERN.test(line));
        if (allBullets) {
          return lines.map((line) => line.replace(BULLET_PATTERN, ""));
        }
        return lines.map((line) =>
          BULLET_PATTERN.test(line) ? line : line === "" ? "- " : `- ${line}`,
        );
      });
    case "ordered-list":
      return transformLines(value, selectionStart, selectionEnd, (lines) => {
        const allOrdered = lines.every((line) => ORDERED_PATTERN.test(line));
        if (allOrdered) {
          return lines.map((line) => line.replace(ORDERED_PATTERN, ""));
        }
        return lines.map((line, index) => `${index + 1}. ${line.replace(ORDERED_PATTERN, "")}`);
      });
  }
}
