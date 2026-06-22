import type { HeaderSpec } from "../ir/index.ts";
import { place, totalBits } from "../ir/index.ts";

// Renders an RFC-style ASCII diagram from the IR. Each bit occupies two columns;
// field cells are separated by `|`, with a full bit-tick separator between rows.
//
// Known MVP limitation: labels wider than their cell are truncated rather than
// stacked vertically (the hand-drawn TCP flags block uses vertical text).

function center(text: string, width: number): string {
  if (text.length >= width) return text.slice(0, width);
  const pad = width - text.length;
  const left = Math.floor(pad / 2);
  return " ".repeat(left) + text + " ".repeat(pad - left);
}

export function renderAscii(spec: HeaderSpec): string {
  const placed = place(spec);
  const rowBits = spec.rowBits;
  const numRows = Math.max(1, Math.ceil(totalBits(spec) / rowBits));

  // The row index on which a field's label is drawn (its vertical middle).
  const labelRow = (off: number, width: number) => {
    const r0 = Math.floor(off / rowBits);
    const r1 = Math.floor((off + width - 1) / rowBits);
    return Math.floor((r0 + r1) / 2);
  };

  // Header rulers: tens digits, then per-bit units, then a separator.
  const cols = rowBits * 2;
  const tens = Array.from({ length: cols }, (_, c) =>
    c % 2 === 1 && ((c - 1) / 2) % 10 === 0 ? String((c - 1) / 2 / 10 % 10) : " ",
  ).join("");
  const units = Array.from({ length: cols }, (_, c) =>
    c % 2 === 1 ? String(((c - 1) / 2) % 10) : " ",
  ).join("");
  const separator = "+" + "-+".repeat(rowBits);

  const lines: string[] = [spec.name, "", tens, units, separator];

  for (let r = 0; r < numRows; r++) {
    const rowStart = r * rowBits;
    const rowEnd = rowStart + rowBits;
    let body = "";
    for (const f of placed) {
      const segStart = Math.max(f.bitOffset, rowStart);
      const segEnd = Math.min(f.bitOffset + f.bitWidth, rowEnd);
      if (segEnd <= segStart) continue;
      const segBits = segEnd - segStart;
      const label = r === labelRow(f.bitOffset, f.bitWidth) ? f.name : "";
      body += "|" + center(label, segBits * 2 - 1);
    }
    lines.push(body + "|");
    lines.push(separator);
  }

  return lines.join("\n") + "\n";
}
