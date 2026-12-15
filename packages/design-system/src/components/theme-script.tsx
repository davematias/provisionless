"use client";

import { DEFAULT_THEME, THEME_STORAGE_KEY } from "../lib/theme.ts";

/** Returns the inline script body that applies the stored theme before hydration. */
export function themeScript(): string {
  return `(function(){try{var key=${JSON.stringify(THEME_STORAGE_KEY)};var fallback=${JSON.stringify(DEFAULT_THEME)};var stored=localStorage.getItem(key);var theme=stored==="light"||stored==="dark"||stored==="system"?stored:fallback;var dark=theme==="dark"||(theme==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",dark);}catch(e){}})();`;
}

/**
 * Inline script that applies the stored theme before hydration to avoid a flash of the wrong theme.
 * The server emits an executable script; client renders use an inert type so React does not warn
 * about script tags created outside the server HTML.
 */
export default function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: themeScript() }}
    />
  );
}
