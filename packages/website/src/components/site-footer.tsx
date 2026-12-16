import { Logo } from "@provisionless/design-system";

import { CookieSettingsButton } from "./analytics-consent.tsx";
import { DOCS_URL, site } from "../lib/site.ts";

export interface SiteFooterProps {
  /** Shows the cookie-settings control when consent-gated analytics is enabled. */
  showCookieSettings?: boolean;
}

export function SiteFooter({ showCookieSettings = false }: SiteFooterProps) {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-6 text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <Logo showWordmark={false} markClassName="size-5" />
          <p>© {new Date().getFullYear()} Provisionless</p>
        </div>
        <div className="flex items-center gap-4">
          <CookieSettingsButton enabled={showCookieSettings} />
          <a
            href={DOCS_URL}
            className="transition-colors hover:text-foreground"
            data-analytics-event="docs_cta_click"
            data-analytics-location="footer"
          >
            Docs
          </a>
          <a
            href={site.githubUrl}
            target="_blank"
            rel="noreferrer"
            className="transition-colors hover:text-foreground"
            data-analytics-event="outbound_github_click"
            data-analytics-location="footer"
          >
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
