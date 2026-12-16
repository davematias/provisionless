import { ThemeProvider, ThemeScript } from "@provisionless/design-system";
import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AnalyticsConsent } from "../components/analytics-consent.tsx";
import { SiteAnalytics } from "../components/site-analytics.tsx";
import { SiteFooter } from "../components/site-footer.tsx";
import { SiteHeader } from "../components/site-header.tsx";
import { resolveAnalyticsConfig } from "../lib/analytics.ts";
import { buildVerificationMetadata, SOCIAL_IMAGE } from "../lib/seo.ts";
import { site } from "../lib/site.ts";

import "./globals.css";

const verification = buildVerificationMetadata({
  NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
  NEXT_PUBLIC_BING_SITE_VERIFICATION: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION,
});

export const metadata: Metadata = {
  metadataBase: new URL(site.siteUrl),
  title: {
    default: site.name,
    template: `%s | ${site.name}`,
  },
  description: site.description,
  ...(verification ? { verification } : {}),
  openGraph: {
    type: "website",
    url: site.siteUrl,
    siteName: site.name,
    title: site.name,
    description: site.description,
    images: [
      {
        url: SOCIAL_IMAGE.path,
        width: SOCIAL_IMAGE.width,
        height: SOCIAL_IMAGE.height,
        alt: SOCIAL_IMAGE.alt,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: site.name,
    description: site.description,
    images: [SOCIAL_IMAGE.path],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  // Read the public variables directly so Next.js inlines them into the server bundle too.
  const analytics = resolveAnalyticsConfig({
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_GA_MEASUREMENT_ID: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
  });
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-svh flex-col bg-background font-sans text-foreground antialiased">
        <ThemeScript />
        <ThemeProvider>
          <RootProvider theme={{ enabled: false }}>
            <SiteAnalytics measurementId={analytics.measurementId} enabled={analytics.enabled} />
            <SiteHeader />
            <div className="flex-1">{children}</div>
            <SiteFooter showCookieSettings={analytics.enabled} />
            <AnalyticsConsent enabled={analytics.enabled} />
          </RootProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
