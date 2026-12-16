import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { JsonLd } from "./json-ld.tsx";

afterEach(cleanup);

it("renders parseable JSON-LD and escapes closing script tags", () => {
  const { container } = render(<JsonLd data={{ "@type": "Thing", text: "</script>" }} />);
  const script = container.querySelector('script[type="application/ld+json"]');
  expect(script).not.toBeNull();
  expect(JSON.parse(script?.textContent ?? "")).toEqual({
    "@type": "Thing",
    text: "</script>",
  });
});
