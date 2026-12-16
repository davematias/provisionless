import { serializeJsonLd } from "../lib/seo.ts";

/**
 * Renders a JSON-LD structured-data block. The payload is serialized with `<`, `>`, and `&`
 * escaped so it cannot close the script element.
 */
export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
