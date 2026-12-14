import { quote, selectionSchema } from "@/features/pricing/catalog";
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  if (Number(request.headers.get("content-length")) > 2048)
    return new Response(null, { status: 413 });
  const parsed = selectionSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return Response.json(
      { error: "Choose a plan and at least one distinct feature." },
      { status: 400 },
    );
  return Response.json(quote(parsed.data));
}
