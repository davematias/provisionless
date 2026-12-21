import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Label } from "./label.tsx";
import { DatePicker, type DatePickerProps } from "./date-picker.tsx";

afterEach(cleanup);

function ControlledDatePicker({
  initialValue = "",
  ...props
}: Omit<DatePickerProps, "value" | "onChange"> & { initialValue?: string }) {
  const [value, setValue] = useState(initialValue);
  return (
    <>
      <DatePicker {...props} value={value} onChange={setValue} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe("DatePicker", () => {
  it("associates an external label and accepts typed ISO dates", () => {
    const onChange = vi.fn();
    render(
      <>
        <Label htmlFor="publish-date">Publish date</Label>
        <DatePicker id="publish-date" placeholder="Pick a date" onChange={onChange} />
      </>,
    );

    const input = screen.getByLabelText("Publish date");
    expect(input.getAttribute("placeholder")).toBe("Pick a date");

    fireEvent.change(input, { target: { value: "2026-12-21" } });
    expect(onChange).toHaveBeenLastCalledWith("2026-12-21");
    expect(input.getAttribute("aria-invalid")).toBeNull();

    fireEvent.change(input, { target: { value: "2026-02-30" } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("clears the value and hides the clear control when empty", () => {
    const onChange = vi.fn();
    render(<DatePicker aria-label="Date" onChange={onChange} />);

    const input = screen.getByLabelText("Date") as HTMLInputElement;
    expect(screen.queryByRole("button", { name: "Clear date" })).toBeNull();

    fireEvent.change(input, { target: { value: "2026-12-21" } });
    const clear = screen.getByRole("button", { name: "Clear date" });
    fireEvent.click(clear);

    expect(input.value).toBe("");
    expect(onChange).toHaveBeenLastCalledWith("");
    expect(screen.queryByRole("button", { name: "Clear date" })).toBeNull();
  });

  it("shows invalid and disabled states and flags out-of-bounds typed dates", () => {
    const { rerender } = render(<DatePicker aria-label="Date" invalid />);
    expect(screen.getByLabelText("Date").getAttribute("aria-invalid")).toBe("true");

    rerender(<DatePicker aria-label="Date" disabled />);
    const disabledInput = screen.getByLabelText("Date") as HTMLInputElement;
    expect(disabledInput.disabled).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Choose date" }) as HTMLButtonElement).disabled,
    ).toBe(true);

    rerender(<DatePicker aria-label="Date" min="2026-12-10" max="2026-12-20" />);
    const input = screen.getByLabelText("Date");
    fireEvent.change(input, { target: { value: "2026-12-25" } });
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("opens the calendar, selects a date, and closes", async () => {
    render(<ControlledDatePicker aria-label="Date" initialValue="2026-12-21" />);
    const input = screen.getByLabelText("Date") as HTMLInputElement;

    fireEvent.click(screen.getByRole("button", { name: "Choose date" }));
    expect(await screen.findByText("December 2026")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /December 24, 2026$/ }));

    expect(input.value).toBe("2026-12-24");
    expect(screen.getByTestId("value").textContent).toBe("2026-12-24");
    await waitFor(() => expect(screen.queryByRole("grid")).toBeNull());
  });

  it("navigates months with the calendar controls and bounds-disabled days", async () => {
    render(<ControlledDatePicker aria-label="Date" initialValue="2026-12-21" />);
    fireEvent.click(screen.getByRole("button", { name: "Choose date" }));
    await screen.findByText("December 2026");

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByText("January 2027")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(screen.getByText("December 2026")).toBeDefined();
    cleanup();

    render(
      <ControlledDatePicker
        aria-label="Date"
        initialValue="2026-12-15"
        min="2026-12-10"
        max="2026-12-20"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Choose date" }));
    const inRange = await screen.findByRole("button", { name: /December 15, 2026$/ });
    const beforeRange = screen.getByRole("button", { name: /December 9, 2026$/ });
    const afterRange = screen.getByRole("button", { name: /December 21, 2026$/ });

    expect(inRange).toHaveProperty("disabled", false);
    expect(beforeRange).toHaveProperty("disabled", true);
    expect(afterRange).toHaveProperty("disabled", true);
  });

  it("supports keyboard navigation and Escape to close", async () => {
    render(<ControlledDatePicker aria-label="Date" initialValue="2026-12-21" />);
    fireEvent.click(screen.getByRole("button", { name: "Choose date" }));

    const focusedDay = await screen.findByRole("button", { name: /December 21, 2026$/ });
    await waitFor(() => expect(document.activeElement).toBe(focusedDay));

    fireEvent.keyDown(focusedDay, { key: "ArrowRight" });
    const nextDay = await screen.findByRole("button", { name: /December 22, 2026$/ });
    await waitFor(() => expect(document.activeElement).toBe(nextDay));

    fireEvent.keyDown(nextDay, { key: "PageDown" });
    expect(await screen.findByText("January 2027")).toBeDefined();
    const nextMonthDay = await screen.findByRole("button", { name: /January 22, 2027$/ });
    await waitFor(() => expect(document.activeElement).toBe(nextMonthDay));

    fireEvent.keyDown(nextMonthDay, { key: "Home" });
    const weekStart = await screen.findByRole("button", { name: /January 17, 2027$/ });
    await waitFor(() => expect(document.activeElement).toBe(weekStart));

    fireEvent.keyDown(weekStart, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("grid")).toBeNull());
  });
});
