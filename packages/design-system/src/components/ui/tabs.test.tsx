import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs.tsx";

afterEach(cleanup);

it("switches tab panels by click and arrow keys", async () => {
  render(
    <Tabs defaultValue="account">
      <TabsList aria-label="Settings">
        <TabsTrigger value="account">Account</TabsTrigger>
        <TabsTrigger value="password">Password</TabsTrigger>
      </TabsList>
      <TabsContent value="account">Account settings</TabsContent>
      <TabsContent value="password">Password settings</TabsContent>
    </Tabs>,
  );

  const accountTab = screen.getByRole("tab", { name: "Account" });
  const passwordTab = screen.getByRole("tab", { name: "Password" });
  expect(accountTab.getAttribute("aria-selected")).toBe("true");
  expect(screen.getByText("Account settings")).toBeDefined();

  fireEvent.mouseDown(passwordTab, { button: 0 });
  passwordTab.focus();
  expect(passwordTab.getAttribute("aria-selected")).toBe("true");
  expect(screen.getByText("Password settings")).toBeDefined();

  fireEvent.keyDown(passwordTab, { key: "ArrowLeft" });
  await waitFor(() => expect(accountTab.getAttribute("aria-selected")).toBe("true"));
  expect(screen.getByText("Account settings")).toBeDefined();
});
