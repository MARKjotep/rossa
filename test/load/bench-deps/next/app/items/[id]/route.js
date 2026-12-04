export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(_request, { params }) {
  const { id } = await params;
  return new Response(JSON.stringify({ id, value: 42 }), {
    headers: { "content-type": "application/json" },
  });
}
