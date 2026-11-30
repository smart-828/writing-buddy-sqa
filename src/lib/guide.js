import { callClaude } from "./claude";
import { buildGuideGeneratorSystem, buildGuideUserMessage } from "../prompts/aiPrompts";

// The AI fills in this form (tool) instead of writing raw JSON text,
// so quotation marks in the example writing can never break the format.
const GUIDE_TOOL = {
  name: "save_guide",
  description: "Save the step-by-step writing guide. Always call this tool once with the complete guide.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      example_topic: { type: "string", description: "The example task, on a different subject from the student's task." },
      steps: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            instruction: { type: "string" },
            tip: { type: "string" },
            example: { type: "string" },
            starters: { type: "array", items: { type: "string" } },
            target_words: { type: "integer" }
          },
          required: ["title", "instruction", "tip", "example", "starters", "target_words"],
          additionalProperties: false
        }
      }
    },
    required: ["example_topic", "steps"],
    additionalProperties: false
  }
};

// Ask the AI for a step-by-step guide for one prompt.
// prompt needs: title, prompt_text (or promptText), type, target_skill (or targetSkill)
export async function generateGuide(prompt, curriculum) {
  const system = buildGuideGeneratorSystem(
    prompt.type,
    prompt.target_skill || prompt.targetSkill,
    curriculum || "n5_scotland"
  );
  const data = await callClaude({
    max_tokens: 8000,
    system,
    messages: [{ role: "user", content: buildGuideUserMessage(prompt) }],
    tools: [GUIDE_TOOL],
    tool_choice: { type: "auto" }
  });
  const block = (data.content || []).find(b => b.type === "tool_use");
  if (!block) throw new Error("The AI did not return a guide this time. Please try again.");
  if (data.stop_reason === "max_tokens") throw new Error("The guide was too long and got cut off. Please try again.");
  const guide = block.input || {};
  if (!guide.example_topic || !Array.isArray(guide.steps) || guide.steps.length < 3) {
    throw new Error("The guide came back incomplete. Please try again.");
  }
  // Remove stray "Title: … Task:" labels from the example topic
  let topic = String(guide.example_topic).trim();
  const taskAt = topic.search(/\btask:\s*/i);
  if (taskAt >= 0) topic = topic.slice(taskAt).replace(/^task:\s*/i, "");
  guide.example_topic = topic.replace(/^title:\s*/i, "").trim();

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
