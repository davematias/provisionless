import { docsLlms } from "../../../lib/source.ts";

export const revalidate = false;
// Other paths are 404s, never cached responses.
export const dynamicParams = false;

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { path } = await params;
  return (await docsLlms.serve(`/${path.join("/")}`)) ?? new Response(null, { status: 404 });
}

export async function generateStaticParams() {
  const params: { path: string[] }[] = [];
  for (const file of await docsLlms.files()) {
    if (!/^\/llms(-full)?\.txt$/.test(file)) {
      params.push({ path: decodeURI(file).slice(1).split("/") });
    }
  }
  return params;
}
