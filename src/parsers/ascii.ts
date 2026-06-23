import type { Field, HeaderSpec } from "../ir/index.ts";

export type AsciiParseResult =
  | { ok: true; spec: HeaderSpec }
  | { ok: false; error: string };

/**
 * Parse an RFC-style ASCII bit diagram into a HeaderSpec.
 *
 * Supports:
 *  - The exact format emitted by renderAscii() (+-+-+ separator, 2 chars/bit)
 *  - Standard RFC diagrams with the same +-+-+ separator convention
 *  - Diagrams with wider cells (e.g. +---+---+), calibrated via the separator
 *
 * Field names are taken from the label text centered in each cell.
 * Multi-row fields (where the label appears only in the middle row) are
 * reconstructed by tracking open segments across row boundaries.
 */
export function parseAscii(input: string): AsciiParseResult {
  const lines = input.split("\n").map((l) => l.trimEnd());

  // Find the first separator line: starts and ends with '+', contains only '+'/'-'.
  const sepLine = lines.find(
    (l) => l.startsWith("+") && l.endsWith("+") && /^[+\-]+$/.test(l) && l.length >= 3,
  );
  if (!sepLine) {
    return { ok: false, error: "No separator line found (expected +-+-+... pattern)" };
  }

  // rowBits = number of '+' chars - 1; charsPerBit = (length - 1) / rowBits.
  const plusCount = (sepLine.match(/\+/g) ?? []).length;
  const rowBits = plusCount - 1;
  if (rowBits <= 0) return { ok: false, error: "Cannot determine row width from separator" };
  const charsPerBit = (sepLine.length - 1) / rowBits;

  // Header name: first non-blank line before any separator/ruler/body line.
  let name = "Header";
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (line.startsWith("+") || line.startsWith("|") || /^[\s\d]+$/.test(line)) break;
    name = t;
    break;
  }

  // Collect body lines (lines that start with '|').
  const bodyLines = lines.filter((l) => l.startsWith("|"));
  if (bodyLines.length === 0) return { ok: false, error: "No body lines found" };

  const fields: Field[] = [];
  // An open segment spans the current row boundary into the next row.
  type OpenSeg = { bitsSoFar: number; label: string };
  let open: OpenSeg | null = null;

  const closeOpen = (seg: OpenSeg): Field => ({
    name: seg.label || "Reserved",
    bitWidth: seg.bitsSoFar,
    kind: "uint",
  });

  for (const line of bodyLines) {
    // Collect all '|' positions.
    const pipes: number[] = [];
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "|") pipes.push(i);
    }
    if (pipes.length < 2) continue;

    const rowEndCol = pipes[pipes.length - 1];

    // Parse each segment between consecutive pipe positions.
    type Seg = { segBits: number; label: string; endsAtRowBoundary: boolean };
    const segs: Seg[] = [];
    for (let i = 0; i + 1 < pipes.length; i++) {
      const a = pipes[i];
      const b = pipes[i + 1];
      // charWidth = segBits * charsPerBit - 1  =>  segBits = (charWidth + 1) / charsPerBit
      const charWidth = b - a - 1;
      const segBits = Math.max(1, Math.round((charWidth + 1) / charsPerBit));
      segs.push({
        segBits,
        label: line.slice(a + 1, b).trim(),
        endsAtRowBoundary: b === rowEndCol,
      });
    }
    if (segs.length === 0) continue;

    // If we have an open segment, check whether the first seg in this row continues it.
    let si = 0;
    if (open !== null) {
      const first = segs[0];
      // Continuation rule: merge unless BOTH segments have labels (disambiguates
      // two adjacent single-row labeled fields from a multi-row field).
      if (open.label === "" || first.label === "") {
        open.bitsSoFar += first.segBits;
        if (first.label) open.label = first.label;
        if (!first.endsAtRowBoundary) {
          // Field ended inside this row; close it.
          fields.push(closeOpen(open));
          open = null;
        }
        // else: still open, will continue into the next row.
        si = 1;
      } else {
        // Both labeled → close the open segment as its own field.
        fields.push(closeOpen(open));
        open = null;
        // si = 0: fall through to process first seg as a fresh field.
      }
    }

    // Process remaining segments in this row.
    for (; si < segs.length; si++) {
      const seg = segs[si];
      if (seg.endsAtRowBoundary) {
        // Hold open; will determine continuation after seeing the next row.
        open = { bitsSoFar: seg.segBits, label: seg.label };
      } else {
        fields.push({ name: seg.label || "Reserved", bitWidth: seg.segBits, kind: "uint" });
      }
    }
  }

  // Close any segment still open after the last row.
  if (open !== null) fields.push(closeOpen(open));

  if (fields.length === 0) return { ok: false, error: "No fields parsed" };

  // Snap rowBits to the nearest supported display value (≥ actual).
  const validRowBits = ([8, 16, 32, 64] as const).find((v) => v >= rowBits) ?? 64;

  return { ok: true, spec: { name, rowBits: validRowBits, fields } };
}
