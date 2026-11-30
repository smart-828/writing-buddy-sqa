import { callClaude } from "./claude";
import { buildSystemPrompt } from "../prompts/aiPrompts";
import { saveSubmission, checkAndAwardStreakBonus } from "./db";

export const STARS_PER_SUBMISSION = 3;

export function countWords(text) {
  return text && text.trim() ? text.trim().split(/\s+/).length : 0;
}

// Mark a piece of writing with the AI, save it, award stars.
// Used by both the normal editor and the guided editor.
// Returns what the feedback page needs.
export async function markAndSave({ profile, prompt, text, guided = false, planText = null }) {
  const wordCount = countWords(text);
  const system = buildSystemPrompt(profile.curriculum, prompt.type);
  const userMsg = `Writing prompt: ${prompt.prompt_text}\n\nStudent response:\n${text}`;

  const data = await callClaude({
    max_tokens: 6000,
    system,
    messages: [{ role: "user", content: userMsg }]
  });

  const raw = data.content.map(b => b.text || "").join("").replace(/```json|```/g, "").trim();
  let feedback;
  try {
    feedback = JSON.parse(raw);
  } catch (parseErr) {
    // Try to extract partial JSON if response was cut off
    const match = raw.match(/(\{[\s\S]*"criteria"[\s\S]*"explanation"[\s\S]*)/);
    if (match) {
      const partial = match[1].replace(/,\s*$/, "") + ',"sampleAnswer":"The response was too long to generate a sample answer. Please try again."}';
      try { feedback = JSON.parse(partial); } catch (e2) { throw new Error("AI response was too long. Please try again."); }
    } else {
      throw new Error("AI response was too long. Please try again.");
    }
  }

  // Normalise score to 20
  const rawTotal = feedback.criteria.reduce((s, c) => s + c.score, 0);
  const maxRaw = feedback.criteria.length * 5;
  const scoreOutOf20 = Math.round((rawTotal / maxRaw) * 20);

  const submissionId = await saveSubmission(profile.id, {
    promptId: prompt.id,
    promptTitle: prompt.title,
    responseText: text,
    wordCount,
    writingType: prompt.type,
    curriculum: profile.curriculum,
    scoreTotal: scoreOutOf20,
    starsEarned: STARS_PER_SUBMISSION,
    aiFeedback: feedback,
    targetSkill: prompt.target_skill || null,
    guided,
    planText
  });

  const streakBonus = await checkAndAwardStreakBonus(profile.id);

  return {
    submissionId,
    state: { feedback, scoreOutOf20, starsEarned: STARS_PER_SUBMISSION, wordCount, streakBonus }
  };
}
