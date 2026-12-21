"use client";

import { Bold, Eye, Heading2, Italic, Link, List, ListOrdered, Pencil } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";

import { applyMarkdownFormat, type MarkdownFormat } from "../../lib/markdown.ts";
import { cn } from "../../lib/utils.ts";
import { Button } from "./button.tsx";

export interface MarkdownEditorProps {
  /** Id applied to the textarea so an external label can reference it. */
  id?: string;
  /** Form field name for the textarea. */
  name?: string;
  /** Controlled Markdown text. */
  value?: string;
  /** Called with the updated Markdown text when the user edits or formats it. */
  onChange?: (value: string) => void;
  /** Placeholder shown while the editor is empty. */
  placeholder?: string;
  /** Initial visible textarea rows. Defaults to 8. */
  rows?: number;
  /** Disables the textarea, toolbar, and preview toggle. */
  disabled?: boolean;
  /** Makes the textarea read-only while still allowing preview. */
  readOnly?: boolean;
  /** Marks the textarea as required. */
  required?: boolean;
  /** Shows the invalid state around the editor. */
  invalid?: boolean;
  /** Classes applied to the editor wrapper. */
  className?: string;
  /** Accessible label for the textarea when no external label is linked. */
  "aria-label"?: string;
  /** Id of an element that labels the textarea. */
  "aria-labelledby"?: string;
  /** Id of an element that describes the textarea. */
  "aria-describedby"?: string;
}

interface FormatAction {
  format: MarkdownFormat;
  label: string;
  icon: ReactNode;
}

const FORMAT_ACTIONS: readonly FormatAction[] = [
  { format: "heading", label: "Heading", icon: <Heading2 aria-hidden="true" /> },
  { format: "bold", label: "Bold", icon: <Bold aria-hidden="true" /> },
  { format: "italic", label: "Italic", icon: <Italic aria-hidden="true" /> },
  { format: "link", label: "Link", icon: <Link aria-hidden="true" /> },
  { format: "bullet-list", label: "Bulleted list", icon: <List aria-hidden="true" /> },
  { format: "ordered-list", label: "Numbered list", icon: <ListOrdered aria-hidden="true" /> },
];

const PREVIEW_CLASSES = cn(
  "min-h-36 px-3 py-2 text-sm leading-relaxed",
  "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
  "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs",
  "[&_em]:italic [&_h1]:mt-4 [&_h1]:mb-2 [&_h1]:text-2xl [&_h1]:font-semibold",
  "[&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold",
  "[&_hr]:my-3 [&_hr]:border-border [&_li]:my-1 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5",
  "[&_p]:my-2 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3",
  "[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_strong]:font-semibold [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5",
);

/**
 * Controlled Markdown editor with a formatting toolbar (heading, bold, italic, link, bulleted and
 * numbered lists), an edit/preview toggle, and a safe preview. The preview skips raw HTML and
 * relies on react-markdown's safe URL handling, so scripts and event handlers in content are never
 * rendered or executed.
 */
export function MarkdownEditor({
  id,
  name,
  value,
  onChange,
  placeholder = "Write Markdown…",
  rows = 8,
  disabled = false,
  readOnly = false,
  required = false,
  invalid = false,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
}: MarkdownEditorProps) {
  const currentValue = value ?? "";
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [pendingSelection, setPendingSelection] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!pendingSelection || mode !== "edit") {
      return;
    }
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.focus();
    textarea.setSelectionRange(pendingSelection.start, pendingSelection.end);
    setPendingSelection(null);
  }, [mode, pendingSelection, currentValue]);

  function applyFormat(format: MarkdownFormat) {
    const textarea = textareaRef.current;
    const start = textarea ? textarea.selectionStart : currentValue.length;
    const end = textarea ? textarea.selectionEnd : currentValue.length;
    const result = applyMarkdownFormat(currentValue, start, end, format);
    onChange?.(result.value);
    setPendingSelection({ start: result.selectionStart, end: result.selectionEnd });
  }

  const toolbarDisabled = disabled || readOnly || mode === "preview";

  return (
    <div
      data-slot="markdown-editor"
      data-invalid={invalid ? "true" : undefined}
      className={cn(
        "rounded-md border border-input bg-transparent shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30",
        invalid && "border-destructive ring-destructive/20 dark:ring-destructive/40",
        disabled && "opacity-50",
        className,
      )}
    >
      <div
        role="toolbar"
        aria-label="Markdown formatting"
        className="flex flex-wrap items-center gap-0.5 border-b border-input p-1"
      >
        {FORMAT_ACTIONS.map((action) => (
          <Button
            key={action.format}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={action.label}
            title={action.label}
            disabled={toolbarDisabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => applyFormat(action.format)}
          >
            {action.icon}
          </Button>
        ))}
        <div className="ml-auto">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            aria-pressed={mode === "preview"}
            onClick={() => setMode((current) => (current === "edit" ? "preview" : "edit"))}
          >
            {mode === "preview" ? (
              <>
                <Pencil aria-hidden="true" />
                Edit
              </>
            ) : (
              <>
                <Eye aria-hidden="true" />
                Preview
              </>
            )}
          </Button>
        </div>
      </div>
      {mode === "edit" ? (
        <textarea
          ref={textareaRef}
          id={id}
          name={name}
          value={currentValue}
          onChange={(event) => onChange?.(event.target.value)}
          placeholder={placeholder}
          rows={rows}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          aria-invalid={invalid || undefined}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          className="min-h-36 w-full resize-y bg-transparent px-3 py-2 font-mono text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
      ) : (
        <div
          data-slot="markdown-editor-preview"
          role="region"
          aria-label="Markdown preview"
          aria-live="polite"
          className={PREVIEW_CLASSES}
        >
          {currentValue.trim() === "" ? (
            <p className="text-muted-foreground">Nothing to preview.</p>
          ) : (
            <ReactMarkdown skipHtml>{currentValue}</ReactMarkdown>
          )}
        </div>
      )}
    </div>
  );
}
