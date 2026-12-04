export const dynamic = "force-dynamic";
export const revalidate = 0;

export function GET() {
  return new Response(JSON.stringify({ ok: true, id: "123", value: 42 }), {
    headers: { "content-type": "application/json" },
  });
}
