/**
 * Cloudflare Worker to proxy /api/chat -> Groq and /api/image -> Pollinations.
 * Deploy with wrangler and set the GROQ_API_KEY secret (wrangler secret put GROQ_API_KEY).
 *
 * The worker keeps your Groq key secret and returns JSON for chat and image bytes for images.
 */
const GROQ_API_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const POLLINATIONS_BASE = "https://image.pollinations.ai/prompt/";

async function callGroq(prompt, mode, env){
  const styles = {
    hint: "You are Thinknite, a friendly tutor. Give a single short hint (1-2 sentences). No spoilers.",
    answer: "You are Thinknite, a friendly tutor. Give a concise, structured explanation in under 8 lines.",
    general: "You are Thinknite, concise and friendly."
  };
  const system = styles[mode] || styles.general;
  const payload = {
    model: "llama-3.1-8b-instant",
    messages: [
      { role: "system", content: system },
      { role: "user", content: prompt }
    ],
    max_tokens: 500
  };

  const key = env.GROQ_API_KEY;
  if (!key) return "[Error] Groq API key not configured on server.";

  const resp = await fetch(GROQ_API_ENDPOINT, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${key}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (resp.status === 401) return "[Error] Invalid Groq API key (401).";
  if (!resp.ok) return `[Groq Error] ${resp.status} ${await resp.text()}`;

  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content;
  return (content && content.trim()) || "[Groq Error] unexpected response format";
}

function pollinationsUrlForPrompt(prompt){
  return POLLINATIONS_BASE + encodeURIComponent(prompt);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/chat" && request.method === "POST") {
      try {
        const body = await request.json();
        const message = body?.message;
        const mode = body?.mode || "general";
        if (!message) return new Response(JSON.stringify({ error: "missing 'message' field" }), { status: 400, headers: { "Content-Type": "application/json" }});
        const reply = await callGroq(message, mode, env);
        return new Response(JSON.stringify({ reply }), { status: 200, headers: { "Content-Type": "application/json" }});
      } catch (err) {
        return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: { "Content-Type": "application/json" }});
      }
    }

    if (url.pathname === "/api/image" && request.method === "GET") {
      const prompt = url.searchParams.get("prompt") || "";
      if (!prompt) return new Response(JSON.stringify({ error: "missing 'prompt' query param" }), { status: 400, headers: { "Content-Type": "application/json" }});
      const pollUrl = pollinationsUrlForPrompt(prompt);
      try {
        const resp = await fetch(pollUrl);
        if (!resp.ok) return new Response(JSON.stringify({ error: `image fetch failed: ${resp.status}` }), { status: 502, headers: { "Content-Type": "application/json" }});
        const headers = new Headers();
        headers.set("Content-Type", resp.headers.get("content-type") || "image/png");
        return new Response(resp.body, { status: 200, headers });
      } catch (err) {
        return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: { "Content-Type": "application/json" }});
      }
    }

    return new Response("Not found", { status: 404 });
  }
};