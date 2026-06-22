import type { Field, FieldKind, HeaderSpec } from "../ir/index.ts";

const KINDS: FieldKind[] = ["uint", "enum", "flags", "bytes", "variable"];

interface Props {
  spec: HeaderSpec;
  selected: number | null;
  onSelect: (index: number | null) => void;
  onChange: (spec: HeaderSpec) => void;
}

export function Inspector({ spec, selected, onSelect, onChange }: Props) {
  if (selected === null || !spec.fields[selected]) {
    return <p style={{ color: "#888", fontSize: 13 }}>Select a field, or drag across the empty cells to draw a new one.</p>;
  }
  const field = spec.fields[selected];

  const update = (patch: Partial<Field>) =>
    onChange({ ...spec, fields: spec.fields.map((f, i) => (i === selected ? { ...f, ...patch } : f)) });

  const remove = () => {
    onChange({ ...spec, fields: spec.fields.filter((_, i) => i !== selected) });
    onSelect(null);
  };

  const row: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4, marginBottom: 12 };
  const label: React.CSSProperties = { fontSize: 12, color: "#666", fontWeight: 600 };
  const input: React.CSSProperties = { padding: "6px 8px", border: "1px solid #ccc", borderRadius: 6, fontSize: 13 };

  return (
    <div style={{ fontSize: 13 }}>
      <div style={row}>
        <span style={label}>Name</span>
        <input style={input} value={field.name} onChange={(e) => update({ name: e.target.value })} />
      </div>
      <div style={row}>
        <span style={label}>Kind</span>
        <select style={input} value={field.kind} onChange={(e) => update({ kind: e.target.value as FieldKind })}>
          {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
      </div>
      <div style={row}>
        <span style={label}>Width (bits){field.kind === "variable" ? " — display only" : ""}</span>
        <input
          style={input}
          type="number"
          min={1}
          value={field.bitWidth}
          onChange={(e) => update({ bitWidth: Math.max(1, Number(e.target.value) || 1) })}
        />
      </div>
      <div style={row}>
        <span style={label}>Description</span>
        <input style={input} value={field.description ?? ""} onChange={(e) => update({ description: e.target.value })} />
      </div>

      <div style={{ display: "flex", marginTop: 8 }}>
        <button onClick={remove} style={{ marginLeft: "auto", color: "#a00" }}>delete</button>
      </div>
    </div>
  );
}
