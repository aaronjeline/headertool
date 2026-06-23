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
import { parseAscii } from "./parsers/ascii.ts";

type Target = "ascii" | "c" | "vest" | "json" | "from-ascii";

const isTextEntry = (el: Element | null) =>
  !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT");

export function App() {
  const history = useHistory<HeaderSpec>(tcpHeader);
  const spec = history.present;
  const [selected, setSelected] = useState<number | null>(null);
  const [target, setTarget] = useState<Target>("ascii");
  const workspaceRef = useRef<HTMLDivElement>(null);

  const [jsonText, setJsonText] = useState(() => JSON.stringify(tcpHeader, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const jsonFocusedRef = useRef(false);
  const lastValidSpecRef = useRef<HeaderSpec>(tcpHeader);

  const [asciiText, setAsciiText] = useState("");
  const [asciiError, setAsciiError] = useState<string | null>(null);
  const [asciiInfo, setAsciiInfo] = useState<string | null>(null);
  // Always-current reference to spec, used in effects that can't list spec as a dep.
  const specRef = useRef(spec);
  specRef.current = spec;

  const diags = useMemo(() => validate(spec), [spec]);
  const output = useMemo(
    () =>
      target === "ascii"
        ? renderAscii(spec)
        : target === "c"
          ? generateC(spec)
          : target === "vest"
            ? generateVest(spec)
            : "",
    [spec, target],
  );

  const undo = () => { history.undo(); setSelected(null); };
  const redo = () => { history.redo(); setSelected(null); };

  // Sync JSON textarea from spec when not editing (undo/redo/preset changes).
  useEffect(() => {
    if (!jsonFocusedRef.current) {
      lastValidSpecRef.current = spec;
      setJsonText(JSON.stringify(spec, null, 2));
      setJsonError(null);
    }
  }, [spec]);

  // Re-initialize JSON textarea when switching to the JSON tab.
  useEffect(() => {
    if (target === "json") {
      lastValidSpecRef.current = specRef.current;
      setJsonText(JSON.stringify(specRef.current, null, 2));
      setJsonError(null);
    }
  // specRef is a ref, intentionally excluded from deps.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const handleJsonFocus = () => {
    jsonFocusedRef.current = true;
    history.checkpoint();
  };

  const handleJsonChange = (text: string) => {
    setJsonText(text);
    try {
      const parsed: unknown = JSON.parse(text);
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        typeof (parsed as Record<string, unknown>).name !== "string" ||
        typeof (parsed as Record<string, unknown>).rowBits !== "number" ||
        !Array.isArray((parsed as Record<string, unknown>).fields)
      ) {
        setJsonError('Must have "name" (string), "rowBits" (number), and "fields" (array)');
        return;
      }
      const candidate = parsed as HeaderSpec;
      const errs = validate(candidate).filter((d) => d.severity === "error");
      if (errs.length) {
        setJsonError(errs.map((d) => d.message).join(" · "));
        return;
      }
      setJsonError(null);
      lastValidSpecRef.current = candidate;
      history.replace(candidate);
    } catch (e) {
      setJsonError(e instanceof Error ? e.message : "Invalid JSON");
    }
  };

  const handleJsonBlur = () => {
    jsonFocusedRef.current = false;
    if (jsonError) {
      // Revert to last known-good spec so the textarea stays consistent.
      setJsonText(JSON.stringify(lastValidSpecRef.current, null, 2));
      setJsonError(null);
    } else {
      // Commit the edit as a single undoable step and re-format.
      history.set(lastValidSpecRef.current);
      setJsonText(JSON.stringify(lastValidSpecRef.current, null, 2));
    }
  };

  const handleAsciiChange = (text: string) => {
    setAsciiText(text);
    if (!text.trim()) {
      setAsciiError(null);
      setAsciiInfo(null);
      return;
    }
    const result = parseAscii(text);
    if (!result.ok) {
      setAsciiError(result.error);
      setAsciiInfo(null);
      return;
    }
    const errs = validate(result.spec).filter((d) => d.severity === "error");
    if (errs.length) {
      setAsciiError(errs.map((d) => d.message).join(" · "));
      setAsciiInfo(null);
      return;
    }
    setAsciiError(null);
    setAsciiInfo(`Loaded ${result.spec.fields.length} field${result.spec.fields.length === 1 ? "" : "s"}`);
    history.set(result.spec);
    setSelected(null);
  };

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

      <div style={{ display: "flex", gap: 8, margin: "16px 0 8px", flexWrap: "wrap" }}>
        {(["ascii", "c", "vest", "json", "from-ascii"] as const).map((t) => (
          <button key={t} onClick={() => setTarget(t)} style={{ ...btn, background: target === t ? "#222" : "#fff", color: target === t ? "#fff" : "#222" }}>
            {t === "ascii" ? "ASCII diagram" : t === "c" ? "C struct" : t === "vest" ? "Vest (.vest)" : t === "json" ? "JSON" : "from ASCII"}
          </button>
        ))}
      </div>

      {diags.length > 0 && target !== "from-ascii" && (
        <ul style={{ fontSize: 13, paddingLeft: 18 }}>
          {diags.map((d, i) => (
            <li key={i} style={{ color: d.severity === "error" ? "#a00" : "#a60" }}>
              [{d.severity}] {d.message}
            </li>
          ))}
        </ul>
      )}

      {target === "json" ? (
        <div>
          <textarea
            style={{
              width: "100%",
              minHeight: 320,
              background: "#f6f8fa",
              color: "#1f2328",
              border: `1px solid ${jsonError ? "#c00" : "#e5e5e5"}`,
              padding: "1rem",
              borderRadius: 8,
              fontSize: 13,
              lineHeight: 1.5,
              fontFamily: "monospace, monospace",
              boxSizing: "border-box",
              resize: "vertical",
            }}
            value={jsonText}
            onChange={(e) => handleJsonChange(e.target.value)}
            onFocus={handleJsonFocus}
            onBlur={handleJsonBlur}
            spellCheck={false}
          />
          {jsonError && (
            <div style={{ color: "#a00", fontSize: 13, marginTop: 4 }}>{jsonError}</div>
          )}
        </div>
      ) : target === "from-ascii" ? (
        <div>
          <textarea
            style={{
              width: "100%",
              minHeight: 320,
              background: "#f6f8fa",
              color: "#1f2328",
              border: `1px solid ${asciiError ? "#c00" : asciiInfo ? "#090" : "#e5e5e5"}`,
              padding: "1rem",
              borderRadius: 8,
              fontSize: 13,
              lineHeight: 1.5,
              fontFamily: "monospace, monospace",
              boxSizing: "border-box",
              resize: "vertical",
            }}
            value={asciiText}
            onChange={(e) => handleAsciiChange(e.target.value)}
            placeholder={"Paste an RFC-style ASCII bit diagram here, e.g.:\n\nMyHeader\n\n 0                   1                   2                   3\n 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1\n+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+\n|          Source Port          |       Destination Port        |\n+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+"}
            spellCheck={false}
          />
          {asciiError && (
            <div style={{ color: "#a00", fontSize: 13, marginTop: 4 }}>{asciiError}</div>
          )}
          {asciiInfo && !asciiError && (
            <div style={{ color: "#070", fontSize: 13, marginTop: 4 }}>{asciiInfo} — switch to another tab to inspect or export</div>
          )}
        </div>
      ) : (
        <pre style={{ background: "#f6f8fa", color: "#1f2328", border: "1px solid #e5e5e5", padding: "1rem", borderRadius: 8, overflowX: "auto", fontSize: 13, lineHeight: 1.5 }}>
          {output}
        </pre>
      )}
    </main>
  );
}
