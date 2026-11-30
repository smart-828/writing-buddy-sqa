// Vercel serverless function: the ONLY place that talks to the Anthropic API.
// The API key lives in the Vercel environment variable ANTHROPIC_API_KEY and is
// never sent to the browser.
//
// Every request must carry a Firebase ID token (Authorization: Bearer <token>)
// from a signed-in Writing Buddy user. The model and token limits are fixed
// here on the server, so the browser cannot ask for anything more expensive.

const MODEL = "claude-sonnet-5-5";
const MAX_TOKENS_CAP = 8000;
const MAX_INPUT_CHARS = 60000;

// Public Firebase web key (same one already in src/lib/firebase.js).
const FIREBASE_WEB_API_KEY = "AIzaSyBNq28a1fUHwWX3bzt4OSjt6khkRFNtWZQ";

async function verifyFirebaseUser(idToken) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_WEB_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken })
    }
  );
  if (!res.ok) return null;
  const data = await res.json();
  const user = data.users && data.users[0];
  if (!user || user.disabled) return null;
  return user.localId;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: "Server is missing ANTHROPIC_API_KEY" });
    return;
  }

  const auth = req.headers.authorization || "";
  const idToken = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!idToken) {
    res.status(401).json({ error: "Not signed in" });
    return;
  }

  let uid;
  try {
    uid = await verifyFirebaseUser(idToken);
  } catch (e) {
    uid = null;
  }
  if (!uid) {
    res.status(401).json({ error: "Not signed in" });
    return;
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const { system, messages, max_tokens, tools, tool_choice } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: "messages required" });
    return;
  }
  if (tools !== undefined && (!Array.isArray(tools) || tools.length > 5)) {
    res.status(400).json({ error: "Invalid tools" });
    return;
  }
  const size = JSON.stringify({ system, messages, tools }).length;
  if (size > MAX_INPUT_CHARS) {
    res.status(413).json({ error: "Request too large" });
    return;
  }

  const tokens = Math.min(Math.max(parseInt(max_tokens, 10) || 1000, 1), MAX_TOKENS_CAP);

  try {
    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: MODEL, max_tokens: tokens, system, messages,
        ...(tools ? { tools } : {}),
        ...(tools && tool_choice ? { tool_choice } : {})
      })
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      console.error("Anthropic error", upstream.status, data && data.error);
      const reason = data && data.error && data.error.message ? `: ${String(data.error.message).slice(0, 300)}` : "";
      res.status(502).json({ error: `AI request failed (${upstream.status})${reason}` });
      return;
    }
    res.status(200).json({ content: data.content, stop_reason: data.stop_reason });
  } catch (e) {
    console.error("Anthropic fetch failed", e);
    res.status(502).json({ error: "AI request failed" });
  }
};
