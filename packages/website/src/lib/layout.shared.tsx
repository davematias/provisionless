import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

import { DOCS_URL, site } from "./site.ts";

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: "Documentation",
      url: DOCS_URL,
    },
    githubUrl: site.githubUrl,
    links: [
      {
        text: "Home",
        url: "/",
      },
    ],
    themeSwitch: {
      enabled: false,
    },
    searchToggle: {
      enabled: true,
    },
  };
}
