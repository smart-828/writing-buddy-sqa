import { callClaude } from "./claude";
import { buildGuideGeneratorSystem, buildGuideUserMessage } from "../prompts/aiPrompts";

function parseJson(data) {
  const raw = data.content.map(b => b.text || "").join("").replace(/```json|```/g, "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  return JSON.parse(start >= 0 ? raw.slice(start, end + 1) : raw);
}

// Ask the AI for a step-by-step guide for one prompt.
// prompt needs: title, prompt_text (or promptText), type, target_skill (or targetSkill)
export async function generateGuide(prompt, curriculum) {
  const system = buildGuideGeneratorSystem(
    prompt.type,
    prompt.target_skill || prompt.targetSkill,
    curriculum || "n5_scotland"
  );
  const data = await callClaude({
    max_tokens: 3500,
    system,
    messages: [{ role: "user", content: buildGuideUserMessage(prompt) }]
  });
  const guide = parseJson(data);
  if (!guide.example_topic || !Array.isArray(guide.steps) || guide.steps.length < 3) {
    throw new Error("The guide came back incomplete. Please try again.");
  }
  guide.steps = guide.steps.map(s => ({
    title: String(s.title || ""),
    instruction: String(s.instruction || ""),
    tip: String(s.tip || ""),
    example: String(s.example || ""),
    starters: Array.isArray(s.starters) ? s.starters.map(String).slice(0, 3) : [],
    target_words: Number(s.target_words) || 0
  }));
  return guide;
}
