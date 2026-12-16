import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from "fumadocs-ui/layouts/docs/page";
import { createRelativeLink } from "fumadocs-ui/mdx";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { JsonLd } from "../../../components/json-ld.tsx";
import { getMDXComponents } from "../../../components/mdx.tsx";
import { buildDocsStructuredData, buildPageMetadata } from "../../../lib/seo.ts";
import { source } from "../../../lib/source.ts";
import { site } from "../../../lib/site.ts";

interface DocsPageProps {
  params: Promise<{ slug?: string[] }>;
}

export default async function Page({ params }: DocsPageProps) {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) {
    notFound();
  }

  const { body: MDX, toc } = await page.data.load();
  const markdownUrl = `${page.url}.md`;
  const description = page.data.description || site.description;

  return (
    <>
      <JsonLd
        data={buildDocsStructuredData({
          title: page.data.title,
          description,
          path: page.url,
          siteUrl: site.siteUrl,
          siteName: site.name,
        })}
      />
      <DocsPage toc={toc} full={page.data.full}>
        <DocsTitle>{page.data.title}</DocsTitle>
        <DocsDescription>{page.data.description}</DocsDescription>
        <div className="flex flex-row gap-2 items-center border-b pt-2 pb-6">
          <MarkdownCopyButton markdownUrl={markdownUrl} />
          <ViewOptionsPopover
            markdownUrl={markdownUrl}
            githubUrl={`${site.githubUrl}/blob/main/packages/website/content/docs/${encodeURI(page.path)}`}
          />
        </div>
        <DocsBody>
          <MDX
            components={getMDXComponents({
              a: createRelativeLink(source, page),
            })}
          />
        </DocsBody>
      </DocsPage>
    </>
  );
}

export function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata({ params }: DocsPageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) {
    notFound();
  }

  return buildPageMetadata({
    title: page.data.title,
    description: page.data.description || site.description,
    path: page.url,
    siteUrl: site.siteUrl,
    siteName: site.name,
    type: "article",
  });
}
