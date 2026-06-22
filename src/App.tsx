import { useEffect, useMemo, useRef, useState } from "react";
import { renderAscii } from "./generators/ascii.ts";
import { generateC } from "./generators/c.ts";
import { generateVest } from "./generators/vest.ts";
import { validate } from "./ir/index.ts";
import { tcpHeader, presets } from "./fixtures/index.ts";
import type { HeaderSpec } from "./ir/index.ts";
import { GridEditor } from "./editor/GridEditor.tsx";
import { Inspector } from "./editor/Inspector.tsx";
import { useHistory } from "./editor/useHistory.ts";

type Target = "ascii" | "c" | "vest";

const isTextEntry = (el: Element | null) =>
  !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT");

export function App() {
  const history = useHistory<HeaderSpec>(tcpHeader);
  const spec = history.present;
  const [selected, setSelected] = useState<number | null>(null);
  const [target, setTarget] = useState<Target>("ascii");
  const workspaceRef = useRef<HTMLDivElement>(null);

  const diags = useMemo(() => validate(spec), [spec]);
  const output = useMemo(
    () => (target === "ascii" ? renderAscii(spec) : target === "c" ? generateC(spec) : generateVest(spec)),
    [spec, target],
  );

  const undo = () => { history.undo(); setSelected(null); };
  const redo = () => { history.redo(); setSelected(null); };

  // Keyboard: undo/redo + Escape to deselect (ignored while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setSelected(null); return; }
      if (isTextEntry(document.activeElement)) return;
      if ((e.key === "Backspace" || e.key === "Delete") && selected !== null) {
        e.preventDefault();
        history.set({ ...spec, fields: spec.fields.filter((_, i) => i !== selected) });
        setSelected(null);
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Click anywhere outside the editor + inspector deselects.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (workspaceRef.current && !workspaceRef.current.contains(e.target as Node)) setSelected(null);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, []);

  const btn: React.CSSProperties = { padding: "6px 12px", border: "1px solid #ccc", borderRadius: 6, cursor: "pointer", background: "#fff" };
  const panel: React.CSSProperties = { border: "1px solid #e5e5e5", borderRadius: 10, padding: 16 };

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "1.25rem", maxWidth: 1100, margin: "0 auto" }}>
      <h1 style={{ marginBottom: 4 }}>headertool</h1>

      <div style={{ display: "flex", gap: 10, alignItems: "center", margin: "12px 0", flexWrap: "wrap" }}>
        <input
          style={{ padding: "6px 8px", border: "1px solid #ccc", borderRadius: 6, fontSize: 14, fontWeight: 600 }}
          value={spec.name}
          onChange={(e) => history.set({ ...spec, name: e.target.value })}
        />
        <label style={{ fontSize: 13, color: "#666" }}>
          row bits{" "}
          <select value={spec.rowBits} onChange={(e) => history.set({ ...spec, rowBits: Number(e.target.value) })}>
            {[8, 16, 32, 64].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <button style={{ ...btn, opacity: history.canUndo ? 1 : 0.4 }} disabled={!history.canUndo} onClick={undo} title="Undo (⌘/Ctrl+Z)">↶ undo</button>
        <button style={{ ...btn, opacity: history.canRedo ? 1 : 0.4 }} disabled={!history.canRedo} onClick={redo} title="Redo (⌘/Ctrl+Shift+Z)">↷ redo</button>
        <select
          style={{ ...btn, marginLeft: "auto" }}
          value=""
          onChange={(e) => {
            const preset = presets.find((p) => p.id === e.target.value);
            if (preset) { history.set(preset.spec); setSelected(null); }
          }}
        >
          <option value="" disabled>load preset…</option>
          {presets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </div>

      <div ref={workspaceRef} style={{ display: "grid", gridTemplateColumns: "1fr 260px", gap: 16, alignItems: "start" }}>
        <div style={{ ...panel, overflowX: "auto" }}>
          <GridEditor
            spec={spec}
            selected={selected}
            onSelect={setSelected}
            commit={history.set}
            live={history.replace}
            checkpoint={history.checkpoint}
          />
        </div>
        <div style={panel}>
          <h3 style={{ marginTop: 0, fontSize: 14 }}>Field</h3>
          <Inspector spec={spec} selected={selected} onSelect={setSelected} onChange={history.set} />
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, margin: "16px 0 8px" }}>
        {(["ascii", "c", "vest"] as const).map((t) => (
          <button key={t} onClick={() => setTarget(t)} style={{ ...btn, background: target === t ? "#222" : "#fff", color: target === t ? "#fff" : "#222" }}>
            {t === "ascii" ? "ASCII diagram" : t === "c" ? "C struct" : "Vest (.vest)"}
          </button>
        ))}
      </div>

      {diags.length > 0 && (
        <ul style={{ fontSize: 13, paddingLeft: 18 }}>
          {diags.map((d, i) => (
            <li key={i} style={{ color: d.severity === "error" ? "#a00" : "#a60" }}>
              [{d.severity}] {d.message}
            </li>
          ))}
        </ul>
      )}

      <pre style={{ background: "#f6f8fa", color: "#1f2328", border: "1px solid #e5e5e5", padding: "1rem", borderRadius: 8, overflowX: "auto", fontSize: 13, lineHeight: 1.5 }}>
        {output}
      </pre>
    </main>
  );
}
