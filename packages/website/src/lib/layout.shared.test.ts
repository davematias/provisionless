import { expect, it } from "vitest";

import { baseOptions } from "./layout.shared.tsx";
import { DOCS_URL, GITHUB_URL } from "./site.ts";

it("configures docs navigation with site links and shared theme settings", () => {
  const options = baseOptions();

  expect(options.nav).toEqual({ title: "Documentation", url: DOCS_URL });
  expect(options.githubUrl).toBe(GITHUB_URL);
  expect(options.links).toContainEqual({ text: "Home", url: "/" });
  expect(options.themeSwitch).toEqual({ enabled: false });
  expect(options.searchToggle).toEqual({ enabled: true });
});
