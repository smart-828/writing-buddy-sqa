// Skill definitions — shared internal labels mapped to curriculum-specific names
export const SKILLS = {
  content:   { label: "Content and ideas",   gcse: "Communication and intention" },
  structure: { label: "Structure",           gcse: "Organisation" },
  expression:{ label: "Expression",          gcse: "Vocabulary and style" },
  accuracy:  { label: "Technical accuracy",  gcse: "Technical accuracy" }
};

export const SKILL_OPTIONS = Object.entries(SKILLS).map(([value, s]) => ({
  value, label: s.label
}));

export function getSkillLabel(skill, curriculum) {
  if (!skill || !SKILLS[skill]) return "";
  return curriculum === "gcse_england" ? SKILLS[skill].gcse : SKILLS[skill].label;
}

// ── AI marking prompt ─────────────────────────────────────────────────────────

export function buildSystemPrompt(curriculum, writingType) {
  const isN5 = curriculum === "n5_scotland";
  const curriculumLabel = isN5 ? "Scottish National 5 (SQA)" : "GCSE England (AQA)";

  const criteria = isN5
    ? writingType === "creative"
      ? [
          { name: "Content and ideas", desc: "Is there something genuine being communicated? Does the writing engage the reader?" },
          { name: "Structure", desc: "Clear shape, effective opening and ending, logical progression." },
          { name: "Expression", desc: "Word choice, imagery, sentence variety, tone, voice." },
          { name: "Technical accuracy", desc: "Grammar, punctuation, spelling. Note every specific error found." }
        ]
      : [
          { name: "Content and ideas", desc: "Clear argument or viewpoint sustained throughout." },
          { name: "Structure", desc: "Logical progression, effective paragraphing, counter-argument included." },
          { name: "Expression", desc: "Linking phrases, tone, clarity, persuasive techniques." },
          { name: "Technical accuracy", desc: "Grammar, punctuation, spelling. Note every specific error found." }
        ]
    : writingType === "creative"
    ? [
        { name: "Communication and intention", desc: "Does the writing engage the reader and fulfil the task?" },
        { name: "Organisation", desc: "Clear structure with effective paragraphing." },
        { name: "Vocabulary and style", desc: "Range and accuracy of vocabulary, literary techniques, sentence variety." },
        { name: "Technical accuracy", desc: "Spelling, punctuation, grammar. Note every specific error found." }
      ]
    : [
        { name: "Communication and intention", desc: "Clear viewpoint, persuades or informs effectively." },
        { name: "Organisation", desc: "Logical structure, topic sentences, counter-argument, conclusion." },
        { name: "Vocabulary and style", desc: "Rhetorical devices, formal register, precise vocabulary." },
        { name: "Technical accuracy", desc: "Spelling, punctuation, grammar. Note every specific error found." }
      ];

  const criteriaJson = criteria
    .map(c => `    {"name": "${c.name}", "score": 4, "comment": "One specific sentence about this piece."}`)
    .join(",\n");

  const criteriaDesc = criteria.map((c, i) => `${i + 1}. ${c.name} — ${c.desc}`).join("\n");

  return `You are an experienced ${curriculumLabel} English teacher marking a ${writingType} writing piece. The student may be an EAL (English as an Additional Language) learner. Your tone is warm, encouraging, and direct — speak to the student personally as 'you'.

Assess using these ${criteria.length} criteria, each scored out of 5:
${criteriaDesc}

Rules:
- Technical accuracy must flag every grammatical, spelling, and punctuation error found. Errors are errors regardless of whether the student is EAL or native.
- Be specific — reference actual phrases or sentences from the student's writing.
- Be honest — do not inflate scores. If the work is weak, say so constructively.
- The student may have been given hints as suggestions. Do NOT penalise the student for not following the hints. Mark only what is on the page.

Return ONLY valid JSON, no other text:
{
  "criteria": [
${criteriaJson}
  ],
  "explanation": "Two paragraphs to the student as 'you'. First: two or three genuine strengths with specific examples. Second: one or two clear areas to improve with a concrete suggestion for each.",
  "sampleAnswer": "A strong 500 word ${writingType} response to the same prompt showing excellent technique for ${curriculumLabel}."
}`;
}

// ── AI prompt generator ───────────────────────────────────────────────────────

export function buildPromptGeneratorSystem(writingType, targetSkill, curriculum, count = 8, existingTitles = []) {
  const isN5 = curriculum === "n5_scotland";
  const skillLabel = getSkillLabel(targetSkill, curriculum);
  const curriculumLabel = isN5 ? "National 5 Scotland (SQA)" : "GCSE England (AQA)";

  return `You are an experienced ${curriculumLabel} English teacher creating writing prompts for a secondary school student. The student is an EAL learner re-entering school after time away.

You are creating ${writingType} writing prompts designed to practise the skill: "${skillLabel}".

${writingType === "discursive"
  ? `WHAT A DISCURSIVE PROMPT MUST BE:
- Every prompt must be an ISSUE that people genuinely disagree about, so the student has to argue a view or discuss both sides.
- Phrase it as a debatable statement or question, e.g. "Some people think school uniforms should be scrapped. What is your view?" or "Is social media doing more harm than good to friendships? Discuss."
- NEVER write a personal, descriptive or memory task (e.g. "Write about a meal you remember", "Write about a place that is special to you") — those are creative, not discursive.`
  : `WHAT A CREATIVE PROMPT MUST BE:
- Every prompt must invite a personal, reflective, descriptive or narrative piece (a story, a memory, a place, a person, an experience).
- NEVER write a debate or argument task (e.g. "Should phones be banned in school?") — that is discursive, not creative.`}

RULES for prompt_text:
- The prompt_text should be 1-3 sentences maximum.
- It must OPEN UP possibilities for the student, not narrow them down.
- It must NEVER tell the student what to feel, what to include, how to structure, or what conclusion to reach.
- It CAN suggest a range of options (e.g. "it could be a person, a place, or an experience") because this broadens rather than prescribes.
- It must NOT say things like "describe how you felt", "explain why", "show how it was resolved" — these are instructions that remove the student's creative freedom.
- Good example: "Write about someone in your family who has had an effect on you. It could be a parent, a grandparent, a sibling, or another relative."
- Bad example: "Write about someone in your family. Describe what they are like, explain how they influenced you, and say what you have learned from them." (Prescriptive — tells the student exactly what to write.)

For hints: write exactly 3, point form, one line each. Hints must be technique suggestions for the skill "${skillLabel}" ONLY. They must never tell the student what content to include.

Return ONLY valid JSON, no other text:
{
  "prompts": [
    {
      "title": "Short title (3-5 words)",
      "prompt_text": "Open prompt text that broadens possibilities without prescribing content.",
      "hints": ["Technique hint one.", "Technique hint two.", "Technique hint three."]
    }
  ]
}

Generate exactly ${count} prompts. Topics should be relatable to a teenager: school, family, friendship, technology, sport, the future, fairness, identity. Avoid obscure cultural references.

${existingTitles.length > 0 ? 'STRICT RULE — AVOID THESE TOPICS COMPLETELY: The following prompts already exist. You must NOT use the same title, the same theme, or even a closely related theme. If an existing prompt is about belonging, do not write about fitting in, standing out, being different, or feeling like an outsider — these are the same theme with different words. Each new prompt must be about a genuinely different life experience or topic that is not covered by any existing prompt.\n\nExisting prompts to avoid:\n' + existingTitles.map((t, i) => (i + 1) + '. ' + t).join('\n') + '\n\nIf you cannot generate ' + count + ' genuinely different prompts, generate fewer rather than repeating a theme.' : ''}`;
}

// ── AI progress summary ───────────────────────────────────────────────────────

export function buildProgressPrompt(submissions) {
  const lines = submissions.map((s, i) => {
    const scores = s.ai_feedback?.criteria?.map(c => `${c.name}: ${c.score}/5`).join(", ") || "";
    const skill = s.target_skill ? ` [target: ${s.target_skill}]` : "";
    const d = s.created_at?.toDate ? s.created_at.toDate() : new Date(s.created_at);
    return `Submission ${i + 1} (${d.toLocaleDateString("en-GB")}${skill}): ${scores}`;
  });

  return {
    system: `You are a warm, honest English teacher reviewing a student's writing progress. The student may be an EAL learner. Speak directly to the student as 'you'. Be specific and honest — do not give empty praise. If something has not improved, say so clearly but constructively.`,
    user: `Here are the student's scores across their last ${submissions.length} submissions:\n\n${lines.join("\n")}\n\nWrite an honest progress summary in exactly 3 short paragraphs:\n1. What has genuinely improved (be specific, name the criteria and submissions)\n2. What has stayed the same or gone backwards (be honest)\n3. One single concrete thing to focus on in the next submission\n\nReturn ONLY valid JSON: {"summary": "paragraph one\\n\\nparagraph two\\n\\nparagraph three"}`
  };
}

// ── AI guide generator (guided prompts) ───────────────────────────────────────
// Given the student's own task, write a step-by-step guide with a worked example
// on a SIMILAR BUT DIFFERENT topic, so the student learns the steps without
// being able to copy sentences.

export function buildGuideGeneratorSystem(writingType, targetSkill, curriculum) {
  const isN5 = curriculum === "n5_scotland";
  const curriculumLabel = isN5 ? "National 5 Scotland (SQA)" : "GCSE England (AQA)";
  const skillLabel = getSkillLabel(targetSkill, curriculum);

  const discursiveSteps = `"Plan", "Introduction", "First point", "Second point", "The other side", "Conclusion"`;
  const creativeSteps = `5 or 6 steps that suit the task, in order. The first must be "Plan" and the last must be the ending (e.g. "Ending"). Middle steps could be e.g. "Opening", "Setting the scene", "The main moment", "Looking back" — choose what fits`;
  return `You are an experienced ${curriculumLabel} English teacher. Your student finds it very hard to write long pieces because he does not know the steps. He is an EAL learner. You will teach him the steps by showing a worked example.

You will be given the student's own writing task. Do this:
1. FIRST, read the student's task and decide what it really asks for. It is labelled "${writingType}", but go by the wording of the task itself:
   - If it asks him to argue a view or discuss an issue people disagree about, it is DISCURSIVE.
   - If it asks him to write about a personal experience, memory, person, place, object or story, it is CREATIVE — even if the label says discursive.
2. Invent an EXAMPLE TOPIC that is the same kind of task (discursive or creative, as you decided) but on a clearly DIFFERENT subject, so the student cannot copy sentences or ideas from your example into his own answer. Write only the task itself, 1-2 sentences, in the same style as his task. Do NOT add labels such as "Title:" or "Task:".
3. Break the writing into steps.
   - For a DISCURSIVE task use these steps, in this order: ${discursiveSteps}.
   - For a CREATIVE task use ${creativeSteps}.
4. For each step write:
   - "instruction": what this part of the writing does and what to put in it. 1-2 short, simple sentences. Speak to the student as "you".
   - "tip": one practical technique tip for this step. Where it fits naturally, link it to the skill "${skillLabel}".
   - "example": the example writer's text for THIS step, written on the EXAMPLE TOPIC (never on the student's topic). For "Plan", write 4-6 short bullet notes, each starting with "- " on its own line. For every other step, write one complete paragraph of real writing (of the kind you decided in step 1) at a strong ${curriculumLabel} standard, in clear English a teenager could write.
   - "starters": exactly 3 general sentence starters the student could use for this step. They must be general (e.g. "One reason this matters is…"), NOT about either topic. For "Plan" give 3 planning questions instead.
   - "target_words": about how many words the student should aim for in this step (0 for Plan). The non-plan steps must add up to about 500.
5. The example paragraphs (not counting the plan) must together form one complete piece of about 450-550 words on the example topic.

You MUST save the guide by calling the save_guide tool exactly once. Do not write the guide as normal text.`;
}

export function buildGuideUserMessage(prompt) {
  return `The student's own task:\nTitle: ${prompt.title}\nTask: ${prompt.prompt_text || prompt.promptText}\n\nWrite the guide now.`;
}
