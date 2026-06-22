import type { HeaderSpec } from "./types.ts";
import { place } from "./index.ts";

export type Severity = "error" | "warning";

export interface Diagnostic {
  severity: Severity;
  message: string;
  /** Index into spec.fields, when the diagnostic is field-specific. */
  fieldIndex?: number;
}

const MAX_BITFIELD_WIDTH = 64;

export function validate(spec: HeaderSpec): Diagnostic[] {
  const diags: Diagnostic[] = [];
  const placed = place(spec);

  if (spec.rowBits <= 0 || !Number.isInteger(spec.rowBits)) {
    diags.push({ severity: "error", message: `rowBits must be a positive integer (got ${spec.rowBits}).` });
  }

  const seen = new Map<string, number>();
  placed.forEach((f, i) => {
    if (f.name.trim() === "") {
      diags.push({ severity: "error", message: `Field ${i} has an empty name.`, fieldIndex: i });
    }
    const key = f.name.trim().toLowerCase();
    if (seen.has(key)) {
      diags.push({
        severity: "error",
        message: `Duplicate field name "${f.name}" (also field ${seen.get(key)}).`,
        fieldIndex: i,
      });
    } else if (key) {
      seen.set(key, i);
    }

    if (f.kind !== "variable") {
      if (!Number.isInteger(f.bitWidth) || f.bitWidth <= 0) {
        diags.push({ severity: "error", message: `Field "${f.name}" has invalid width ${f.bitWidth}.`, fieldIndex: i });
      }
      if (f.bitWidth > MAX_BITFIELD_WIDTH) {
        diags.push({
          severity: "error",
          message: `Field "${f.name}" is ${f.bitWidth} bits; integer accessors support at most ${MAX_BITFIELD_WIDTH}. Use a "bytes" field.`,
          fieldIndex: i,
        });
      }
    }

    if (f.kind === "variable" && i !== placed.length - 1) {
      diags.push({
        severity: "error",
        message: `Variable-length field "${f.name}" must be the last field.`,
        fieldIndex: i,
      });
    }

    if (f.kind === "bytes" && (f.bitOffset % 8 !== 0 || f.bitWidth % 8 !== 0)) {
      diags.push({
        severity: "warning",
        message: `"bytes" field "${f.name}" is not byte-aligned (offset ${f.bitOffset}, width ${f.bitWidth}); it will be emitted as an integer accessor instead.`,
        fieldIndex: i,
      });
    }
  });

  // Byte-alignment of the fixed portion.
  const fixedBits = placed
    .filter((f) => f.kind !== "variable")
    .reduce((sum, f) => sum + f.bitWidth, 0);
  if (fixedBits % 8 !== 0) {
    diags.push({
      severity: "warning",
      message: `Fixed header is ${fixedBits} bits, not a whole number of bytes; the trailing partial byte may be padded.`,
    });
  }

  return diags;
}

export function hasErrors(diags: Diagnostic[]): boolean {
  return diags.some((d) => d.severity === "error");
}
