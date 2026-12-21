import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Button } from "./button.tsx";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip.tsx";

afterEach(cleanup);

it("shows a tooltip on keyboard focus and hides it again", async () => {
  render(
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button>Info</Button>
        </TooltipTrigger>
        <TooltipContent>Helpful details</TooltipContent>
      </Tooltip>
    </TooltipProvider>,
  );

  const trigger = screen.getByRole("button", { name: "Info" });
  fireEvent.focus(trigger);

  const tooltip = await screen.findByRole("tooltip");
  expect(tooltip.textContent).toBe("Helpful details");
  expect(tooltip.getAttribute("data-slot")).toBe("tooltip-content");

  fireEvent.blur(trigger);
  await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
});
