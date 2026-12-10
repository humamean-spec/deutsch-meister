export async function onRequest(context) {
  const { request, env } = context;
  const kv = env.DEUTSCH_KV;
  const h = { "Content-Type": "application/json" };
  if (!kv) return new Response(JSON.stringify({ error: "KV belum dipasang" }), { status: 500, headers: h });

  const url = new URL(request.url);
  if (request.method === "GET") {
    const uid = url.searchParams.get("userId");
    const type = url.searchParams.get("type");
    const gid = url.searchParams.get("gameId");
    if (type === "profile") return new Response(JSON.stringify({ data: await kv.get(`profile:${uid}`, "json") }), { headers: h });
    if (type === "list") {
      const list = await kv.list({ prefix: `progress:${uid}:` });
      return new Response(JSON.stringify({ gameIds: list.keys.map(k => k.name.replace(`progress:${uid}:`, "")) }), { headers: h });
    }
    if (type === "game") return new Response(JSON.stringify({ data: await kv.get(`progress:${uid}:${gid}`, "json") }), { headers: h });
  }
  if (request.method === "POST") {
    const { userId, type, gameId, data } = await request.json();
    const key = type === "profile" ? `profile:${userId}` : `progress:${userId}:${gameId}`;
    await kv.put(key, JSON.stringify(data));
    return new Response(JSON.stringify({ ok: true }), { headers: h });
  }
  if (request.method === "DELETE") {
    await kv.delete(`progress:${url.searchParams.get("userId")}:${url.searchParams.get("gameId")}`);
    return new Response(JSON.stringify({ ok: true }), { headers: h });
  }
  return new Response("OK", { headers: h });
}
