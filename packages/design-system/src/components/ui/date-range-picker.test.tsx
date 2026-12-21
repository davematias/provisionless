import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import {
  DateRangePicker,
  type DateRange,
  type DateRangePickerProps,
} from "./date-range-picker.tsx";

afterEach(cleanup);

function ControlledRangePicker({
  initialValue = { start: "", end: "" },
  ...props
}: Omit<DateRangePickerProps, "value" | "onChange"> & { initialValue?: DateRange }) {
  const [value, setValue] = useState(initialValue);
  return (
    <>
      <DateRangePicker {...props} value={value} onChange={setValue} />
      <output data-testid="range">{`${value.start}|${value.end}`}</output>
    </>
  );
}

describe("DateRangePicker", () => {
  it("renders a labeled group with start and end date inputs", () => {
    render(<DateRangePicker />);

    expect(screen.getByRole("group", { name: "Date range" })).toBeDefined();
    expect(screen.getByLabelText("Start date")).toBeDefined();
    expect(screen.getByLabelText("End date")).toBeDefined();
  });

  it("selects start and end dates from the calendar", async () => {
    render(<ControlledRangePicker initialValue={{ start: "2026-12-10", end: "" }} />);

    const chooseButtons = screen.getAllByRole("button", { name: "Choose date" });
    fireEvent.click(chooseButtons[0]!);
    expect(await screen.findByText("December 2026")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /December 12, 2026$/ }));
    expect(screen.getByTestId("range").textContent).toBe("2026-12-12|");

    cleanup();
    render(<ControlledRangePicker initialValue={{ start: "2026-12-10", end: "2026-12-12" }} />);
    const buttons = screen.getAllByRole("button", { name: "Choose date" });
    fireEvent.click(buttons[1]!);
    expect(await screen.findByText("December 2026")).toBeDefined();
    const disabledDay = screen.getByRole("button", { name: /December 9, 2026$/ });
    expect(disabledDay).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: /December 14, 2026$/ }));
    expect(screen.getByTestId("range").textContent).toBe("2026-12-10|2026-12-14");
  });

  it("disables end dates before the start in the end calendar", async () => {
    render(<ControlledRangePicker initialValue={{ start: "2026-12-15", end: "2026-12-20" }} />);

    const chooseButtons = screen.getAllByRole("button", { name: "Choose date" });
    fireEvent.click(chooseButtons[1]!);
    expect(await screen.findByText("December 2026")).toBeDefined();

    const beforeStart = screen.getByRole("button", { name: /December 14, 2026$/ });
    const onStart = screen.getByRole("button", { name: /December 15, 2026$/ });
    expect(beforeStart).toHaveProperty("disabled", true);
    expect(onStart).toHaveProperty("disabled", false);
  });

  it("clears an end date that falls before a newly chosen start", () => {
    render(<ControlledRangePicker initialValue={{ start: "2026-12-10", end: "2026-12-15" }} />);

    const startInput = screen.getByLabelText("Start date") as HTMLInputElement;
    fireEvent.change(startInput, { target: { value: "2026-12-20" } });

    expect(screen.getByTestId("range").textContent).toBe("2026-12-20|");
    expect((screen.getByLabelText("End date") as HTMLInputElement).value).toBe("");
  });

  it("flags an end date typed before the start", () => {
    render(<ControlledRangePicker initialValue={{ start: "2026-12-15", end: "2026-12-20" }} />);

    const endInput = screen.getByLabelText("End date");
    fireEvent.change(endInput, { target: { value: "2026-12-10" } });

    expect(screen.getByTestId("range").textContent).toBe("2026-12-15|2026-12-10");
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("End date must be on or after the start date.");
    expect(endInput.getAttribute("aria-invalid")).toBe("true");
    expect(endInput.getAttribute("aria-describedby")).toBe(alert.getAttribute("id"));

    fireEvent.change(endInput, { target: { value: "2026-12-18" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(endInput.getAttribute("aria-invalid")).toBeNull();
  });

  it("marks both fields invalid when the invalid prop is set and honors disabled", () => {
    const { rerender } = render(<DateRangePicker invalid />);
    expect(screen.getByLabelText("Start date").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("End date").getAttribute("aria-invalid")).toBe("true");

    rerender(<DateRangePicker disabled />);
    expect((screen.getByLabelText("Start date") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText("End date") as HTMLInputElement).disabled).toBe(true);
  });
});
