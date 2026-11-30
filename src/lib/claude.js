import { auth } from "./firebase";

// Calls our own server (/api/claude), which holds the Anthropic key.
// Returns the same shape the pages used before: { content: [...] }.
export async function callClaude({ system, messages, max_tokens, tools, tool_choice }) {
  const user = auth.currentUser;
  if (!user) throw new Error("Please sign in again.");
  const idToken = await user.getIdToken();

  const res = await fetch("/api/claude", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({ system, messages, max_tokens, tools, tool_choice })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "AI request failed. Please try again.");
  return data;
}
