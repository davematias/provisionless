import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import ThemeProvider, { useTheme } from "./theme-provider.tsx";
import ThemeToggle from "./theme-toggle.tsx";
import { THEME_STORAGE_KEY } from "../lib/theme.ts";

beforeEach(() => {
  document.documentElement.className = "";
  window.localStorage.clear();
});

afterEach(cleanup);

it("throws when useTheme is used outside a provider", () => {
  function Consumer() {
    useTheme();
    return null;
  }

  expect(() => render(<Consumer />)).toThrow("useTheme must be used within a ThemeProvider");
});

it("applies the system preference by default", async () => {
  render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  );

  await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(false));
});

it("restores a persisted theme on mount", async () => {
  window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

  render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  );

  await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(true));
});

it("keeps the initial resolved theme stable before applying the system preference", async () => {
  const matchMedia = vi.spyOn(window, "matchMedia").mockReturnValue({
    matches: true,
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  } as MediaQueryList);
  const rendered: string[] = [];

  function Consumer() {
    const { resolvedTheme } = useTheme();
    rendered.push(resolvedTheme);
    return <ThemeToggle />;
  }

  try {
    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>,
    );

    expect(rendered[0]).toBe("light");
    await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(true));
    expect(rendered.at(-1)).toBe("dark");
  } finally {
    matchMedia.mockRestore();
  }
});

it("renders both theme icons so CSS can select the active one before hydration", () => {
  render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  );

  const toggle = screen.getByRole("button", { name: "Toggle dark mode" });
  expect(toggle.querySelector(".lucide-sun")).not.toBeNull();
  expect(toggle.querySelector(".lucide-moon")).not.toBeNull();
});

it("toggles between light and dark and persists the choice", async () => {
  render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  );

  const toggle = screen.getByRole("button", { name: "Toggle dark mode" });

  fireEvent.click(toggle);
  await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(true));
  expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

  fireEvent.click(toggle);
  await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(false));
  expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
});
