import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { getAdminPrompts, addPrompt, togglePrompt, setPromptGuide } from "../../lib/db";
import { generateGuide } from "../../lib/guide";
import { buildPromptGeneratorSystem } from "../../prompts/aiPrompts";
import { Card, Button, Badge, SectionLabel, EmptyState, Spinner } from "../../components/shared/UI";
import { callClaude } from "../../lib/claude";

const SKILL_OPTIONS = [
  { value: "content",    label: "Content and ideas" },
  { value: "structure",  label: "Structure" },
  { value: "expression", label: "Expression" },
  { value: "accuracy",   label: "Technical accuracy" }
];

const skillColor = s => ({ content: "blue", structure: "purple", expression: "green", accuracy: "amber" }[s] || "gray");
const typeColor  = t => t === "creative" ? "green" : "amber";

export default function AdminPrompts() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [prompts, setPrompts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Generate mode
  const [generating, setGenerating] = useState(false);
  const [genForm, setGenForm] = useState({ type: "creative", targetSkill: "expression", count: "8" });
  const [generated, setGenerated] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [makeGuided, setMakeGuided] = useState(false);
  const [saveProgress, setSaveProgress] = useState("");
  const [guideBusy, setGuideBusy] = useState(null);   // prompt id currently getting a guide
  const [openGuide, setOpenGuide] = useState(null);   // prompt id whose guide is shown

  useEffect(() => {
    if (profile?.id) {
      getAdminPrompts(profile.id).then(p => { setPrompts(p); setLoading(false); });
    }
  }, [profile]);

  async function handleGenerate() {
    setGenerating(true);
    setGenerated([]);
    setSelected(new Set());
    try {
      const count = Math.min(Math.max(parseInt(genForm.count) || 8, 1), 20);
      const existingTitles = prompts.map(p => p.title + ': ' + p.prompt_text);
      const system = buildPromptGeneratorSystem(genForm.type, genForm.targetSkill, profile.curriculum || "n5_scotland", count, existingTitles);
      const data = await callClaude({
          max_tokens: 2000,
          system,
          messages: [{ role: "user", content: "Generate the prompts now." }]
        });
      const text = data.content.map(b => b.text || "").join("").replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(text);
      setGenerated(parsed.prompts || []);
    } catch (e) {
      alert("Generation failed: " + e.message);
    } finally {
      setGenerating(false);
    }
  }

  function toggleSelect(i) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  }

  async function handleSaveSelected() {
    if (!selected.size) return;
    setSaving(true);
    const curriculum = profile.curriculum || "n5_scotland";
    const indexes = [...selected];
    const savedIdx = [];
    const failed = [];
    try {
      for (let n = 0; n < indexes.length; n++) {
        const i = indexes[n];
        const g = generated[i];
        const base = {
          title: g.title,
          promptText: g.prompt_text,
          type: genForm.type,
          targetSkill: genForm.targetSkill,
          hints: g.hints
        };
        try {
          let guide = null;
          if (makeGuided) {
            setSaveProgress(`Writing step-by-step guide ${n + 1} of ${indexes.length}…`);
            guide = await generateGuide({ ...base, prompt_text: g.prompt_text, target_skill: genForm.targetSkill }, curriculum);
          }
          await addPrompt(profile.id, { ...base, guide });
          savedIdx.push(i);
        } catch (e) {
          failed.push(g.title);
        }
      }
      const updated = await getAdminPrompts(profile.id);
      setPrompts(updated);
      setGenerated(gen => gen.filter((_, i) => !savedIdx.includes(i)));
      setSelected(new Set());
      if (failed.length) {
        alert("These prompts were not saved because the guide could not be written. They are still in the list — please try again:\n\n" + failed.join("\n"));
      }
    } catch (e) {
      alert("Save failed: " + e.message);
    } finally {
      setSaving(false);
      setSaveProgress("");
    }
  }

  async function handleAddGuide(p) {
    setGuideBusy(p.id);
    try {
      const guide = await generateGuide(p, profile.curriculum || "n5_scotland");
      await setPromptGuide(p.id, guide);
      setPrompts(list => list.map(pr => pr.id === p.id ? { ...pr, guide } : pr));
      setOpenGuide(p.id);
    } catch (e) {
      alert("Could not write the guide: " + e.message);
    } finally {
      setGuideBusy(null);
    }
  }

  async function handleToggle(id, current) {
    await togglePrompt(id, !current);
    setPrompts(p => p.map(pr => pr.id === id ? { ...pr, is_active: !current } : pr));
  }

  return (
    <div style={{ minHeight: "100vh", background: "#f9fafb", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ background: "white", borderBottom: "1px solid #e5e7eb", padding: "0 1.5rem", display: "flex", alignItems: "center", justifyContent: "space-between", height: 56 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Button small variant="ghost" onClick={() => navigate("/admin")}>← Back</Button>
          <span style={{ fontWeight: 600, color: "#111" }}>Writing prompts</span>
        </div>
      </div>

      <div style={{ maxWidth: 800, margin: "0 auto", padding: "2rem 1.5rem" }}>

        {/* Generate panel */}
        <Card style={{ marginBottom: "1.5rem", borderColor: "#2563eb" }}>
          <SectionLabel>Generate prompts with AI</SectionLabel>
          <div style={{ display: "flex", gap: 12, marginBottom: "1rem", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 160 }}>
              <label style={{ fontSize: 13, color: "#374151", display: "block", marginBottom: 6 }}>Writing type</label>
              <select value={genForm.type} onChange={e => setGenForm(f => ({ ...f, type: e.target.value }))}
                style={{ width: "100%", padding: "9px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", color: "#111" }}>
                <option value="creative">Creative writing</option>
                <option value="discursive">Discursive writing</option>
              </select>
            </div>
            <div style={{ flex: 1, minWidth: 160 }}>
              <label style={{ fontSize: 13, color: "#374151", display: "block", marginBottom: 6 }}>Target skill</label>
              <select value={genForm.targetSkill} onChange={e => setGenForm(f => ({ ...f, targetSkill: e.target.value }))}
                style={{ width: "100%", padding: "9px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", color: "#111" }}>
                {SKILL_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div style={{ minWidth: 80 }}>
              <label style={{ fontSize: 13, color: "#374151", display: "block", marginBottom: 6 }}>How many</label>
              <input
                type="number" min="1" max="20" value={genForm.count}
                onChange={e => setGenForm(f => ({ ...f, count: e.target.value }))}
                style={{ width: "100%", padding: "9px 12px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", color: "#111" }}
              />
            </div>
            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <Button variant="primary" onClick={handleGenerate} disabled={generating}>
                {generating ? "Generating…" : "Generate prompts"}
              </Button>
            </div>
          </div>

          {generated.length > 0 && (
            <>
              <div style={{ fontSize: 13, color: "#6b7280", marginBottom: "0.75rem" }}>
                Select the prompts you want to add:
              </div>
              <div style={{ display: "grid", gap: 10, marginBottom: "1rem" }}>
                {generated.map((p, i) => (
                  <div key={i} onClick={() => toggleSelect(i)}
                    style={{
                      padding: "0.875rem 1rem", border: `1px solid ${selected.has(i) ? "#2563eb" : "#e5e7eb"}`,
                      borderRadius: 8, cursor: "pointer", background: selected.has(i) ? "#eff6ff" : "white"
                    }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                      <div style={{
                        width: 20, height: 20, borderRadius: 4, border: `2px solid ${selected.has(i) ? "#2563eb" : "#d1d5db"}`,
                        background: selected.has(i) ? "#2563eb" : "white", flexShrink: 0, marginTop: 1,
                        display: "flex", alignItems: "center", justifyContent: "center"
                      }}>
                        {selected.has(i) && <span style={{ color: "white", fontSize: 12 }}>✓</span>}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 14, fontWeight: 500, color: "#111", marginBottom: 4 }}>{p.title}</div>
                        <div style={{ fontSize: 13, color: "#374151", marginBottom: 8 }}>{p.prompt_text}</div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                          {p.hints?.map((h, hi) => (
                            <div key={hi} style={{ fontSize: 12, color: "#6b7280" }}>• {h}</div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, color: "#374151", marginBottom: "0.75rem", cursor: "pointer" }}>
                <input type="checkbox" checked={makeGuided} onChange={e => setMakeGuided(e.target.checked)} style={{ marginTop: 2 }} />
                <span>
                  <strong>Make these step-by-step (guided)</strong> — adds steps, tips, sentence starters and a worked example on a different topic.
                  Takes about 30 seconds per prompt.
                </span>
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Button variant="primary" onClick={handleSaveSelected} disabled={!selected.size || saving}>
                  {saving ? "Saving…" : `Add ${selected.size} selected ${makeGuided ? "guided " : ""}prompt${selected.size !== 1 ? "s" : ""}`}
                </Button>
                {saveProgress && <span style={{ fontSize: 13, color: "#6b7280" }}>{saveProgress}</span>}
              </div>
            </>
          )}
        </Card>

        {/* Existing prompts */}
        <h3 style={{ fontSize: 15, fontWeight: 600, color: "#111", marginBottom: "1rem" }}>
          Your prompts ({prompts.length})
        </h3>

        {loading ? <Spinner /> : prompts.length === 0 ? (
          <EmptyState icon="📋" title="No prompts yet" body="Generate your first prompts above." />
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {prompts.map(p => (
              <Card key={p.id} style={{ opacity: p.is_active ? 1 : 0.55 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 14, fontWeight: 500, color: "#111" }}>{p.title}</span>
                      <Badge color={typeColor(p.type)}>{p.type}</Badge>
                      {p.target_skill && <Badge color={skillColor(p.target_skill)}>{p.target_skill}</Badge>}
                      {p.guide?.steps?.length > 0 && <Badge color="purple">step by step</Badge>}
                      {!p.is_active && <Badge color="red">Inactive</Badge>}
                    </div>
                    <div style={{ fontSize: 13, color: "#374151", marginBottom: 8 }}>{p.prompt_text}</div>
                    {p.hints?.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        {p.hints.map((h, i) => (
                          <div key={i} style={{ fontSize: 12, color: "#6b7280" }}>• {h}</div>
                        ))}
                      </div>
                    )}
                    <div style={{ display: "flex", gap: 14, marginTop: 10 }}>
                      {p.guide?.steps?.length > 0 && (
                        <button onClick={() => setOpenGuide(openGuide === p.id ? null : p.id)} style={smallLink}>
                          {openGuide === p.id ? "Hide guide ▲" : "Show guide ▼"}
                        </button>
                      )}
                      <button onClick={() => handleAddGuide(p)} disabled={guideBusy === p.id} style={smallLink}>
                        {guideBusy === p.id ? "Writing guide… (about 30 seconds)" : p.guide?.steps?.length > 0 ? "Rewrite guide" : "Add step-by-step guide"}
                      </button>
                    </div>
                    {openGuide === p.id && p.guide?.steps?.length > 0 && <GuidePreview guide={p.guide} />}
                  </div>
                  <div style={{ marginLeft: 16, flexShrink: 0 }}>
                    <Button small variant={p.is_active ? "danger" : "default"}
                      onClick={() => handleToggle(p.id, p.is_active)}>
                      {p.is_active ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const smallLink = { background: "none", border: "none", padding: 0, fontSize: 12, color: "#2563eb", cursor: "pointer", fontFamily: "inherit" };

function GuidePreview({ guide }) {
  return (
    <div style={{ marginTop: 10, borderTop: "1px solid #f3f4f6", paddingTop: 10 }}>
      <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 8 }}>
        <strong>Example topic:</strong> <em>{guide.example_topic}</em>
      </div>
      {guide.steps.map((st, i) => (
        <div key={i} style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#111" }}>
            {i + 1}. {st.title}{st.target_words ? ` (about ${st.target_words} words)` : ""}
          </div>
          <div style={{ fontSize: 12, color: "#374151", margin: "2px 0" }}>{st.instruction}</div>
          {st.tip && <div style={{ fontSize: 12, color: "#92400e" }}>💡 {st.tip}</div>}
          <div style={{ fontSize: 13, color: "#374151", fontFamily: "Georgia, serif", whiteSpace: "pre-wrap", background: "#f9fafb", borderRadius: 6, padding: "6px 10px", margin: "4px 0" }}>{st.example}</div>
          {st.starters?.length > 0 && <div style={{ fontSize: 12, color: "#6b7280" }}>Starters: {st.starters.join("  ·  ")}</div>}
        </div>
      ))}
    </div>
  );
}
