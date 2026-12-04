export const dynamic = "force-dynamic";
export const revalidate = 0;

export function GET() {
  return new Response("ok", {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
