"use client";

// Keep the storage key and fallback in sync with `src/lib/theme.ts`; `theme-script.test.tsx` checks it.
const THEME_SCRIPT = `(function(){try{var key="provisionless-theme";var fallback="system";var stored=localStorage.getItem(key);var theme=stored==="light"||stored==="dark"||stored==="system"?stored:fallback;var dark=theme==="dark"||(theme==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",dark);}catch(e){}})();`;

/** Returns the inline script body that applies the stored theme before hydration. */
export function themeScript(): string {
  return THEME_SCRIPT;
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
