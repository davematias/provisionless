import { docsLlms } from "../../lib/source.ts";

export const revalidate = false;

export async function GET() {
  return (await docsLlms.serve("/llms-full.txt")) ?? new Response(null, { status: 404 });
}
