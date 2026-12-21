import { expect, it } from "vitest";

import * as designSystem from "./index.ts";

it("exports the date picker, date-range picker, and Markdown editor from the package entry", () => {
  for (const name of ["DatePicker", "DateRangePicker", "MarkdownEditor"] as const) {
    expect(typeof designSystem[name]).toBe("function");
  }
});

it("exports the broader admin component library from the package entry", () => {
  const componentNames = [
    "Badge",
    "Breadcrumb",
    "BreadcrumbItem",
    "BreadcrumbLink",
    "BreadcrumbList",
    "BreadcrumbPage",
    "BreadcrumbSeparator",
    "Checkbox",
    "Container",
    "DataTable",
    "Dialog",
    "DialogClose",
    "DialogContent",
    "DialogDescription",
    "DialogFooter",
    "DialogHeader",
    "DialogOverlay",
    "DialogPortal",
    "DialogTitle",
    "DialogTrigger",
    "RadioGroup",
    "RadioGroupItem",
    "Select",
    "SelectContent",
    "SelectGroup",
    "SelectItem",
    "SelectLabel",
    "SelectScrollDownButton",
    "SelectScrollUpButton",
    "SelectSeparator",
    "SelectTrigger",
    "SelectValue",
    "Separator",
    "Switch",
    "Tabs",
    "TabsContent",
    "TabsList",
    "TabsTrigger",
    "Textarea",
    "Toast",
    "ToastAction",
    "ToastClose",
    "ToastDescription",
    "ToastProvider",
    "ToastTitle",
    "ToastViewport",
    "Toggle",
    "Tooltip",
    "TooltipContent",
    "TooltipProvider",
    "TooltipTrigger",
  ] as const;

  for (const name of componentNames) {
    expect(typeof designSystem[name]).toBe("function");
  }
});
