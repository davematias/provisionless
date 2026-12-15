// @vitest-environment node

import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import ThemeScript from "./theme-script.tsx";

it("emits an executable inline script during server rendering", () => {
  const html = renderToStaticMarkup(<ThemeScript />);

  expect(html).toContain('type="text/javascript"');
  expect(html).toContain("provisionless-theme");
});
