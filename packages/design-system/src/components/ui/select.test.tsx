import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Label } from "./label.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select.tsx";

afterEach(cleanup);

if (typeof Element.prototype.scrollIntoView !== "function") {
  Element.prototype.scrollIntoView = () => undefined;
}

it("opens the select with the keyboard and updates the selected option", async () => {
  const onValueChange = vi.fn();
  render(
    <>
      <Label htmlFor="fruit">Fruit</Label>
      <Select onValueChange={onValueChange}>
        <SelectTrigger id="fruit" className="w-48">
          <SelectValue placeholder="Pick a fruit" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="apple">Apple</SelectItem>
          <SelectItem value="banana">Banana</SelectItem>
        </SelectContent>
      </Select>
    </>,
  );

  const trigger = screen.getByRole("combobox", { name: "Fruit" });
  expect(trigger.getAttribute("data-slot")).toBe("select-trigger");

  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  const option = await screen.findByRole("option", { name: "Banana" });
  fireEvent.pointerDown(option, { pointerType: "mouse", button: 0 });
  fireEvent.pointerUp(option, { pointerType: "mouse", button: 0 });

  await waitFor(() => expect(onValueChange).toHaveBeenCalledWith("banana"));
  await waitFor(() => expect(trigger.textContent).toContain("Banana"));
});

it("does not open when the trigger is disabled", () => {
  render(
    <Select disabled>
      <SelectTrigger aria-label="Fruit">
        <SelectValue placeholder="Pick a fruit" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="apple">Apple</SelectItem>
      </SelectContent>
    </Select>,
  );

  const trigger = screen.getByRole("combobox", { name: "Fruit" });
  expect(trigger).toHaveProperty("disabled", true);
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  expect(screen.queryByRole("option")).toBeNull();
});
