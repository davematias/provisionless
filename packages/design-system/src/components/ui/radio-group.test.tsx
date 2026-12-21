import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Label } from "./label.tsx";
import { RadioGroup, RadioGroupItem } from "./radio-group.tsx";

afterEach(cleanup);

it("selects radio options and reports changes", () => {
  const onValueChange = vi.fn();
  render(
    <RadioGroup aria-label="Plan" defaultValue="starter" onValueChange={onValueChange}>
      <div className="flex items-center gap-2">
        <RadioGroupItem id="plan-starter" value="starter" />
        <Label htmlFor="plan-starter">Starter</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem id="plan-pro" value="pro" />
        <Label htmlFor="plan-pro">Pro</Label>
      </div>
    </RadioGroup>,
  );

  const group = screen.getByRole("radiogroup", { name: "Plan" });
  expect(group).toBeDefined();
  const starter = screen.getByRole("radio", { name: "Starter" });
  const pro = screen.getByRole("radio", { name: "Pro" });
  expect(starter.getAttribute("aria-checked")).toBe("true");
  expect(pro.getAttribute("aria-checked")).toBe("false");

  fireEvent.click(pro);
  expect(pro.getAttribute("aria-checked")).toBe("true");
  expect(starter.getAttribute("aria-checked")).toBe("false");
  expect(onValueChange).toHaveBeenLastCalledWith("pro");
});
