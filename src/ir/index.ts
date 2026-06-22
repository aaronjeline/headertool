import type { Field, HeaderSpec, PlacedField } from "./types.ts";

export * from "./types.ts";
export * from "./validate.ts";
export * from "./bits.ts";

/** Assign each field its absolute bit offset, derived from order + widths. */
export function place(spec: HeaderSpec): PlacedField[] {
  let bitOffset = 0;
  return spec.fields.map((f, index) => {
    const placed: PlacedField = { ...f, bitOffset, index };
    bitOffset += f.bitWidth;
    return placed;
  });
}

/** Total bit count of the fixed portion (counts `variable` fields by displayed width). */
export function totalBits(spec: HeaderSpec): number {
  return spec.fields.reduce((sum, f) => sum + f.bitWidth, 0);
}

/** Convert a human field/header name into a snake_case identifier. */
export function snakeCase(name: string): string {
  return (
    name
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .toLowerCase() || "field"
  );
}

export function isVariable(f: Field): boolean {
  return f.kind === "variable";
}
