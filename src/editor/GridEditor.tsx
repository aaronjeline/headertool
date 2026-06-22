import { useEffect, useRef, useState } from "react";
import type { HeaderSpec, FieldKind } from "../ir/index.ts";
import { place, totalBits } from "../ir/index.ts";
import "./editor.css";

const CELL_W = 22;
const ROW_H = 46;
const PAD_LEFT = 52;
const PAD_TOP = 22;
const DRAG_THRESHOLD = 4;

const KIND_COLOR: Record<FieldKind, string> = {
  uint: "#4c78a8",
  enum: "#72b7b2",
  flags: "#e45756",
  bytes: "#b279a2",
  variable: "#f58518",
};

interface Props {
  spec: HeaderSpec;
  selected: number | null;
  onSelect: (index: number | null) => void;
  commit: (spec: HeaderSpec) => void; // discrete, undoable
  live: (spec: HeaderSpec) => void; // transient frame (no history step)
  checkpoint: () => void; // snapshot before a transient sequence
}

type Interaction =
  | { mode: "pending"; index: number; startX: number; startY: number }
  | { mode: "resize"; index: number; startX: number; startWidth: number }
  | { mode: "reorder"; index: number; pos: number }
  | { mode: "draw"; anchorBit: number; currentBit: number };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function fitText(text: string, widthPx: number): string {
  const max = Math.floor(widthPx / 7.2);
  if (text.length <= max) return text;
  if (max <= 1) return "";
  return text.slice(0, Math.max(1, max - 1)) + "…";
}

export function GridEditor({ spec, selected, onSelect, commit, live, checkpoint }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [interaction, setInteraction] = useState<Interaction | null>(null);

  // Refs so the window listeners always see the latest values without re-binding.
  const itRef = useRef<Interaction | null>(null);
  itRef.current = interaction;
  const specRef = useRef(spec);
  specRef.current = spec;
  const cb = useRef({ commit, live, checkpoint, onSelect });
  cb.current = { commit, live, checkpoint, onSelect };

  const rowBits = spec.rowBits;
  const placed = place(spec);
  const total = totalBits(spec);

  const filledRows = Math.ceil(total / rowBits);
  const gridRows = Math.max(1, filledRows + (total % rowBits === 0 ? 1 : 0));
  const width = PAD_LEFT + rowBits * CELL_W + 8;
  const height = PAD_TOP + gridRows * ROW_H + 8;

  function bitAt(clientX: number, clientY: number): number | null {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const col = Math.floor((clientX - rect.left - PAD_LEFT) / CELL_W);
    const row = Math.floor((clientY - rect.top - PAD_TOP) / ROW_H);
    if (col < 0 || col >= rowBits || row < 0 || row >= gridRows) return null;
    return row * rowBits + col;
  }

  // Clamped bit for reorder, so dragging slightly outside still tracks.
  function clampedBit(clientX: number, clientY: number): number {
    const rect = svgRef.current!.getBoundingClientRect();
    const col = clamp(Math.floor((clientX - rect.left - PAD_LEFT) / CELL_W), 0, rowBits - 1);
    const row = clamp(Math.floor((clientY - rect.top - PAD_TOP) / ROW_H), 0, gridRows - 1);
    return row * rowBits + col;
  }

  // Insertion position (0..n) among the current fields, by nearest boundary.
  function posAt(clientX: number, clientY: number): number {
    const bit = clampedBit(clientX, clientY);
    const fields = specRef.current.fields;
    let off = 0;
    for (let i = 0; i < fields.length; i++) {
      const w = fields[i].bitWidth;
      if (bit < off + w / 2) return i;
      off += w;
    }
    return fields.length;
  }

  useEffect(() => {
    if (!interaction) return;
    const move = (e: PointerEvent) => {
      const it = itRef.current;
      if (!it) return;
      const s = specRef.current;
      if (it.mode === "resize") {
        const delta = Math.round((e.clientX - it.startX) / CELL_W);
        cb.current.live({
          ...s,
          fields: s.fields.map((f, i) => (i === it.index ? { ...f, bitWidth: Math.max(1, it.startWidth + delta) } : f)),
        });
      } else if (it.mode === "draw") {
        const b = bitAt(e.clientX, e.clientY);
        if (b !== null) setInteraction({ ...it, currentBit: b });
      } else if (it.mode === "pending") {
        if (Math.hypot(e.clientX - it.startX, e.clientY - it.startY) > DRAG_THRESHOLD) {
          setInteraction({ mode: "reorder", index: it.index, pos: posAt(e.clientX, e.clientY) });
        }
      } else if (it.mode === "reorder") {
        setInteraction({ mode: "reorder", index: it.index, pos: posAt(e.clientX, e.clientY) });
      }
    };
    const up = () => {
      const it = itRef.current;
      const s = specRef.current;
      if (it?.mode === "draw") {
        const reach = Math.max(it.anchorBit, it.currentBit);
        const drawWidth = Math.max(1, reach - total + 1);
        const insertAt = s.fields.length - (s.fields.at(-1)?.kind === "variable" ? 1 : 0);
        const fields = s.fields.slice();
        fields.splice(insertAt, 0, { name: "New Field", bitWidth: drawWidth, kind: "uint" });
        cb.current.commit({ ...s, fields });
        cb.current.onSelect(insertAt);
      } else if (it?.mode === "reorder") {
        const insertAt = it.pos > it.index ? it.pos - 1 : it.pos;
        if (insertAt !== it.index) {
          const fields = s.fields.slice();
          const [f] = fields.splice(it.index, 1);
          fields.splice(insertAt, 0, f);
          cb.current.commit({ ...s, fields });
          cb.current.onSelect(insertAt);
        }
      }
      setInteraction(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interaction, total]);

  function segmentsFor(offset: number, w: number) {
    const segs: { row: number; col: number; bits: number }[] = [];
    let o = offset;
    let remaining = w;
    while (remaining > 0) {
      const row = Math.floor(o / rowBits);
      const col = o % rowBits;
      const bits = Math.min(remaining, rowBits - col);
      segs.push({ row, col, bits });
      o += bits;
      remaining -= bits;
    }
    return segs;
  }

  const labelRowOf = (offset: number, w: number) =>
    Math.floor((Math.floor(offset / rowBits) + Math.floor((offset + w - 1) / rowBits)) / 2);

  const caretBit =
    interaction?.mode === "reorder" ? (placed[interaction.pos]?.bitOffset ?? total) : null;

  return (
    <svg
      ref={svgRef}
      width={width}
      height={height}
      style={{ fontFamily: "ui-monospace, monospace", userSelect: "none", touchAction: "none" }}
      onPointerDown={(e) => {
        const b = bitAt(e.clientX, e.clientY);
        if (b !== null && b >= total) setInteraction({ mode: "draw", anchorBit: b, currentBit: b });
        else onSelect(null);
      }}
    >
      {/* column ruler */}
      {Array.from({ length: rowBits }, (_, c) => (
        <text key={`c${c}`} x={PAD_LEFT + c * CELL_W + CELL_W / 2} y={14} textAnchor="middle" fontSize={9} fill="#888">
          {c % 2 === 0 || rowBits <= 16 ? c : ""}
        </text>
      ))}

      {/* grid cells */}
      {Array.from({ length: gridRows }, (_, r) => (
        <g key={`row${r}`}>
          <text x={PAD_LEFT - 8} y={PAD_TOP + r * ROW_H + ROW_H / 2 + 4} textAnchor="end" fontSize={10} fill="#888">
            {r * rowBits}
          </text>
          {Array.from({ length: rowBits }, (_, c) => (
            <rect
              key={c}
              x={PAD_LEFT + c * CELL_W}
              y={PAD_TOP + r * ROW_H}
              width={CELL_W}
              height={ROW_H}
              fill={r * rowBits + c >= total ? "#fafafa" : "transparent"}
              stroke="#e5e5e5"
              strokeWidth={0.5}
            />
          ))}
        </g>
      ))}

      {/* fields */}
      {placed.map((f) => {
        const color = KIND_COLOR[f.kind];
        const segs = segmentsFor(f.bitOffset, f.bitWidth);
        const lr = labelRowOf(f.bitOffset, f.bitWidth);
        const isSel = selected === f.index;
        const isDragging = interaction?.mode === "reorder" && interaction.index === f.index;
        return (
          <g
            key={f.index}
            className={`ht-field${isDragging ? " ht-dragging" : ""}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              onSelect(f.index);
              setInteraction({ mode: "pending", index: f.index, startX: e.clientX, startY: e.clientY });
            }}
          >
            {segs.map((s, si) => {
              const x = PAD_LEFT + s.col * CELL_W;
              const y = PAD_TOP + s.row * ROW_H;
              const w = s.bits * CELL_W;
              const isLast = si === segs.length - 1;
              return (
                <g key={si}>
                  <rect className="ht-rect" x={x + 1} y={y + 1} width={w - 2} height={ROW_H - 2} rx={3} fill={color} opacity={isSel ? 1 : 0.82} stroke={isSel ? "#111" : "none"} strokeWidth={2} />
                  {s.row === lr && (
                    <text x={x + w / 2} y={y + ROW_H / 2 + 4} textAnchor="middle" fontSize={12} fill="#fff" fontWeight={600} pointerEvents="none">
                      {fitText(f.name, w)}
                    </text>
                  )}
                  <title>{`${f.name} — ${f.kind}, ${f.bitWidth} bit(s) @ ${f.bitOffset}`}</title>
                  {isLast && f.kind !== "variable" && (
                    <rect
                      className="ht-handle"
                      x={x + w - 5}
                      y={y + 1}
                      width={6}
                      height={ROW_H - 2}
                      fill="#fff"
                      opacity={0.35}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelect(f.index);
                        checkpoint();
                        setInteraction({ mode: "resize", index: f.index, startX: e.clientX, startWidth: f.bitWidth });
                      }}
                    />
                  )}
                </g>
              );
            })}
          </g>
        );
      })}

      {/* draw preview */}
      {interaction?.mode === "draw" && (() => {
        const reach = Math.max(interaction.anchorBit, interaction.currentBit);
        return segmentsFor(total, Math.max(1, reach - total + 1)).map((s, i) => (
          <rect key={i} x={PAD_LEFT + s.col * CELL_W + 1} y={PAD_TOP + s.row * ROW_H + 1} width={s.bits * CELL_W - 2} height={ROW_H - 2} rx={3} fill="#4c78a8" opacity={0.4} stroke="#4c78a8" strokeDasharray="4 2" />
        ));
      })()}

      {/* insertion caret */}
      {caretBit !== null && (() => {
        const col = caretBit % rowBits;
        const row = Math.floor(caretBit / rowBits);
        const x = PAD_LEFT + col * CELL_W;
        const y = PAD_TOP + row * ROW_H;
        return (
          <g className="ht-caret">
            <line x1={x} y1={y - 3} x2={x} y2={y + ROW_H + 3} stroke="#111" strokeWidth={2.5} />
            <path d={`M${x - 4} ${y - 3} L${x + 4} ${y - 3} L${x} ${y + 2} Z`} fill="#111" />
            <path d={`M${x - 4} ${y + ROW_H + 3} L${x + 4} ${y + ROW_H + 3} L${x} ${y + ROW_H - 2} Z`} fill="#111" />
          </g>
        );
      })()}
    </svg>
  );
}
