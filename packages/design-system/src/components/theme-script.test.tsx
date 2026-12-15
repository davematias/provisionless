import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";

import ThemeScript, { themeScript } from "./theme-script.tsx";
import { THEME_STORAGE_KEY } from "../lib/theme.ts";

beforeEach(() => {
  document.documentElement.className = "";
  window.localStorage.clear();
});

afterEach(cleanup);

it("renders an inert script on the client so React does not warn", () => {
  const { container } = render(<ThemeScript />);

  expect(container.querySelector("script")?.getAttribute("type")).toBe("text/plain");
});

it("applies a stored dark preference before hydration", () => {
  window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

  new Function(themeScript())();

  expect(document.documentElement.classList.contains("dark")).toBe(true);
});
