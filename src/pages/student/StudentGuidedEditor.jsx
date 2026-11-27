import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { markAndSave, countWords } from "../../lib/marking";

const MIN_WORDS = 300;
const TARGET_WORDS = 500;

// Draft is kept in this browser so David doesn't lose work if he leaves the page.
function draftKey(uid, promptId) { return `wb-guided-draft-${uid}-${promptId}`; }
function loadDraft(key) {
  try { const v = window.localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function saveDraft(key, value) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
}
function clearDraft(key) {
  try { window.localStorage.removeItem(key); } catch (e) { /* storage unavailable */ }
}

const isPlanStep = step => /plan/i.test(step.title) && (step.target_words || 0) === 0;

export default function StudentGuidedEditor({ prompt }) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const guide = prompt.guide;
  const steps = guide.steps;
  const key = draftKey(profile.id, prompt.id);

  const [answers, setAnswers] = useState(() => {
    const d = loadDraft(key);
    return Array.isArray(d?.answers) && d.answers.length === steps.length ? d.answers : steps.map(() => "");
  });
  const [current, setCurrent] = useState(() => {
    const d = loadDraft(key);
    return typeof d?.current === "number" && d.current <= steps.length ? d.current : 0;
  });
  const [showExample, setShowExample] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const textRef = useRef(null);

  useEffect(() => { saveDraft(key, { answers, current }); }, [key, answers, current]);
  useEffect(() => { window.scrollTo(0, 0); }, [current]);

  const planIndex = steps.findIndex(isPlanStep);
  const writingParts = steps.map((s, i) => ({ step: s, text: answers[i] || "", i })).filter(p => p.i !== planIndex);
  const essayText = writingParts.map(p => p.text.trim()).filter(Boolean).join("\n\n");
  const planText = planIndex >= 0 ? (answers[planIndex] || "").trim() : "";
  const wordCount = countWords(essayText);
  const atTarget = wordCount >= TARGET_WORDS;
  const onReview = current === steps.length;

  function setAnswer(i, value) {
    setAnswers(a => a.map((v, j) => (j === i ? value : v)));
  }

  function addStarter(starter) {
    const clean = starter.replace(/[….]+\s*$/, "").trim();
    const prev = answers[current] || "";
    const sep = prev && !/\s$/.test(prev) ? (isPlanStep(steps[current]) ? "\n" : " ") : "";
    setAnswer(current, prev + sep + clean + " ");
    setTimeout(() => textRef.current && textRef.current.focus(), 0);
  }

  async function handleSubmit() {
    if (!essayText) return;
    setLoading(true);
    setError("");
    try {
      const { submissionId, state } = await markAndSave({
        profile, prompt, text: essayText, guided: true, planText
      });
      clearDraft(key);
      navigate(`/student/feedback/${submissionId}`, { state });
    } catch (e) {
      setError(e.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const step = steps[current];
  const stepWords = step ? countWords(answers[current]) : 0;
  const countColor = wordCount < MIN_WORDS ? "#9ca3af" : atTarget ? "#16a34a" : "#f59e0b";

  return (
    <div style={{ minHeight: "100vh", background: "#f9fafb", fontFamily: "system-ui, sans-serif" }}>
      {/* Top bar */}
      <div style={{ background: "white", borderBottom: "1px solid #e5e7eb", padding: "0 1.5rem", display: "flex", alignItems: "center", justifyContent: "space-between", height: 56, position: "sticky", top: 0, zIndex: 10 }}>
        <button onClick={() => navigate(-1)} style={linkBtn}>← Back</button>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 500, color: countColor }}>{wordCount} / {TARGET_WORDS} words</span>
          <div style={{ width: 80, height: 6, background: "#e5e7eb", borderRadius: 999, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${Math.min((wordCount / TARGET_WORDS) * 100, 100)}%`, background: countColor, transition: "width 0.3s ease" }} />
          </div>
        </div>
      </div>

      {/* Step pills */}
      <div style={{ background: "white", borderBottom: "1px solid #e5e7eb", padding: "0.75rem 1.5rem", display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
        {steps.map((s, i) => (
          <StepPill key={i} n={i + 1} label={s.title} active={i === current} done={countWords(answers[i]) > 0} onClick={() => setCurrent(i)} />
        ))}
        <StepPill n="✓" label="Check & submit" active={onReview} done={false} onClick={() => setCurrent(steps.length)} />
      </div>

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "1.5rem" }}>
        {/* His task */}
        <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 10, padding: "0.875rem 1rem", marginBottom: "1.25rem" }}>
          <div style={labelStyle("#1d4ed8")}>Your task</div>
          <div style={{ fontSize: 15, color: "#111", lineHeight: 1.6 }}>{prompt.prompt_text}</div>
        </div>

        {!onReview && step && (
          <>
            <div style={{ marginBottom: "1rem" }}>
              <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 2 }}>Step {current + 1} of {steps.length}</div>
              <h2 style={{ fontSize: 22, fontWeight: 600, color: "#111", margin: "0 0 6px" }}>{step.title}</h2>
              <div style={{ fontSize: 15, color: "#374151", lineHeight: 1.6 }}>{step.instruction}</div>
              {step.tip && (
                <div style={{ marginTop: 8, fontSize: 14, color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, padding: "8px 12px", display: "inline-block" }}>
                  💡 {step.tip}
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "stretch" }}>
              {/* Example */}
              <div style={{ flex: "1 1 380px", background: "white", border: "1px solid #e5e7eb", borderRadius: 12, padding: "1rem 1.25rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={labelStyle("#9ca3af")}>Example — on a different topic</div>
                  <button onClick={() => setShowExample(v => !v)} style={{ ...linkBtn, fontSize: 12, color: "#2563eb" }}>
                    {showExample ? "Hide" : "Show"}
                  </button>
                </div>
                {showExample && (
                  <>
                    <div style={{ fontSize: 13, color: "#6b7280", fontStyle: "italic", marginBottom: 10 }}>{guide.example_topic}</div>
                    <div style={{ fontSize: 15, color: "#374151", lineHeight: 1.8, fontFamily: "Georgia, serif", whiteSpace: "pre-wrap" }}>{step.example}</div>
                  </>
                )}
              </div>

              {/* His turn */}
              <div style={{ flex: "1 1 380px", background: "white", border: "2px solid #2563eb", borderRadius: 12, padding: "1rem 1.25rem", display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={labelStyle("#2563eb")}>Your turn — on your task</div>
                  <div style={{ fontSize: 12, color: "#6b7280" }}>
                    {stepWords} words{step.target_words ? ` · aim for about ${step.target_words}` : ""}
                  </div>
                </div>
                {step.starters?.length > 0 && (
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 6 }}>
                      {isPlanStep(step) ? "Questions to help you plan (tap to add):" : "Stuck? Tap a sentence starter to add it:"}
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {step.starters.map((st, i) => (
                        <button key={i} onClick={() => addStarter(st)} style={{ border: "1px solid #d1d5db", background: "#f9fafb", borderRadius: 999, padding: "5px 12px", fontSize: 13, color: "#374151", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <textarea
                  ref={textRef}
                  value={answers[current] || ""}
                  onChange={e => setAnswer(current, e.target.value)}
                  placeholder={isPlanStep(step) ? "Write short notes, one idea per line…" : "Write this part here…"}
                  autoFocus
                  style={{ flex: 1, minHeight: 260, width: "100%", boxSizing: "border-box", border: "1px solid #e5e7eb", borderRadius: 8, padding: "0.875rem", fontSize: 16, lineHeight: 1.8, fontFamily: "Georgia, serif", color: "#111", resize: "vertical", outline: "none" }}
                />
                {isPlanStep(step) && (
                  <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 6 }}>Your plan is just for you — it is not marked and not counted in your words.</div>
                )}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", marginTop: "1.25rem" }}>
              <button onClick={() => setCurrent(c => Math.max(c - 1, 0))} disabled={current === 0} style={navBtn(false, current === 0)}>← Previous step</button>
              <button onClick={() => setCurrent(c => c + 1)} style={navBtn(true, false)}>
                {current === steps.length - 1 ? "Check my writing →" : "Next step →"}
              </button>
            </div>
          </>
        )}

        {onReview && (
          <div style={{ background: "white", border: "1px solid #e5e7eb", borderRadius: 12, padding: "1.25rem 1.5rem" }}>
            <h2 style={{ fontSize: 22, fontWeight: 600, color: "#111", margin: "0 0 6px" }}>Check your writing</h2>
            <div style={{ fontSize: 14, color: "#6b7280", marginBottom: "1rem" }}>
              This is your whole piece, joined together. Read it through once. Tap "Edit" to change a part.
            </div>

            {writingParts.map(p => (
              <div key={p.i} style={{ marginBottom: "1rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.05em" }}>{p.step.title}</span>
                  <button onClick={() => setCurrent(p.i)} style={{ ...linkBtn, fontSize: 12, color: "#2563eb" }}>Edit</button>
                </div>
                {p.text.trim() ? (
                  <div style={{ fontSize: 16, color: "#111", lineHeight: 1.8, fontFamily: "Georgia, serif", whiteSpace: "pre-wrap" }}>{p.text.trim()}</div>
                ) : (
                  <div style={{ fontSize: 14, color: "#dc2626" }}>Not written yet.</div>
                )}
              </div>
            ))}

            <div style={{ borderTop: "1px solid #f3f4f6", paddingTop: "1rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
              <div style={{ fontSize: 14, color: countColor, fontWeight: 500 }}>
                {wordCount} words
                {atTarget && " — ✓ Great length!"}
                {!atTarget && wordCount >= MIN_WORDS && ` — ${TARGET_WORDS - wordCount} more for full marks`}
                {wordCount > 0 && wordCount < MIN_WORDS && ` — ${MIN_WORDS - wordCount} more recommended`}
              </div>
              <button onClick={handleSubmit} disabled={loading || !essayText}
                style={{ padding: "10px 24px", background: loading || !essayText ? "#e5e7eb" : atTarget ? "#16a34a" : wordCount >= MIN_WORDS ? "#f59e0b" : "#9ca3af", border: "none", borderRadius: 8, color: loading || !essayText ? "#9ca3af" : "white", fontSize: 15, fontWeight: 500, cursor: loading || !essayText ? "not-allowed" : "pointer", fontFamily: "inherit" }}>
                {loading ? "Getting feedback…" : "Submit for feedback"}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div style={{ marginTop: "1rem", padding: "0.75rem 1rem", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, fontSize: 13, color: "#dc2626" }}>{error}</div>
        )}
      </div>

      {loading && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(255,255,255,0.92)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 }}>
          <div style={{ width: 36, height: 36, border: "3px solid #e5e7eb", borderTopColor: "#2563eb", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
          <div style={{ fontSize: 15, color: "#374151", fontWeight: 500 }}>Reading your writing…</div>
          <div style={{ fontSize: 13, color: "#6b7280" }}>This takes about 15 seconds</div>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}
    </div>
  );
}

function StepPill({ n, label, active, done, onClick }) {
  return (
    <button onClick={onClick} style={{
      display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 13,
      border: `1px solid ${active ? "#2563eb" : done ? "#bbf7d0" : "#e5e7eb"}`,
      background: active ? "#2563eb" : done ? "#f0fdf4" : "white",
      color: active ? "white" : done ? "#15803d" : "#374151"
    }}>
      <span style={{ fontWeight: 600 }}>{done && !active ? "✓" : n}</span> {label}
    </button>
  );
}

const linkBtn = { background: "none", border: "none", fontSize: 13, color: "#6b7280", cursor: "pointer", fontFamily: "inherit", padding: 0 };
const labelStyle = color => ({ fontSize: 11, fontWeight: 600, color, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 });
const navBtn = (primary, disabled) => ({
  padding: "10px 20px", borderRadius: 8, fontSize: 14, fontWeight: 500, fontFamily: "inherit",
  cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.4 : 1,
  border: `1px solid ${primary ? "#2563eb" : "#d1d5db"}`,
  background: primary ? "#2563eb" : "white", color: primary ? "white" : "#374151"
});
