import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { CSSProperties, ReactNode } from "react";

import { baseOptions } from "../../lib/layout.shared.tsx";
import { source } from "../../lib/source.ts";

// The shared site header is 3.5rem tall and sticky, so the docs layout offsets its sticky
// navigation and available height beneath it.
const DOCS_CONTAINER_STYLE = {
  "--fd-docs-row-1": "3.5rem",
  "--fd-docs-height": "calc(100dvh - 3.5rem)",
} as CSSProperties;

export default function DocsLayoutRoute({ children }: { children: ReactNode }) {
  return (
    <DocsLayout
      tree={source.getPageTree()}
      {...baseOptions()}
      containerProps={{ style: DOCS_CONTAINER_STYLE }}
    >
      {children}
    </DocsLayout>
  );
}
