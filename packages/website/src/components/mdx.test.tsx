import { Button } from "@provisionless/design-system";
import { expect, it } from "vitest";

import { getMDXComponents } from "./mdx.tsx";

it("shares design-system components with Fumadocs MDX defaults", () => {
  const components = getMDXComponents();

  expect(components.Button).toBe(Button);
  expect(components.Card).toBeDefined();
  expect(components.Cards).toBeDefined();
});
