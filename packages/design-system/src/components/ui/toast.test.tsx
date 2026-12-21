import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "./toast.tsx";

afterEach(cleanup);

it("renders a toast with title, description, action, and close handling", async () => {
  const onOpenChange = vi.fn();
  const onAction = vi.fn();
  render(
    <ToastProvider>
      <Toast open onOpenChange={onOpenChange}>
        <div className="grid gap-1">
          <ToastTitle>Entry saved</ToastTitle>
          <ToastDescription>Your changes are live.</ToastDescription>
        </div>
        <ToastAction altText="Undo" onClick={onAction}>
          Undo
        </ToastAction>
        <ToastClose />
      </Toast>
      <ToastViewport />
    </ToastProvider>,
  );

  expect(await screen.findByText("Entry saved")).toBeDefined();
  expect(screen.getByText("Your changes are live.")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(onOpenChange).toHaveBeenCalledWith(false);

  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

it("applies the destructive variant", () => {
  render(
    <ToastProvider>
      <Toast variant="destructive" defaultOpen>
        <ToastTitle>Delete failed</ToastTitle>
      </Toast>
      <ToastViewport />
    </ToastProvider>,
  );

  expect(screen.getByText("Delete failed").closest('[data-slot="toast"]')?.className).toContain(
    "bg-destructive",
  );
});
