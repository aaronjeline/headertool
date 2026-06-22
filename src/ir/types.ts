// The Field IR is the single source of truth for the whole tool.
//
// A header is an ordered list of fields. Bit offsets are *derived* from the
// order + widths (see `place`), so fields are contiguous by construction —
// there are no gaps or overlaps to validate. "Reserved" space is just a field
// named "Reserved". Bits are numbered MSB-first within each byte and bytes are
// in transmission order, exactly matching the RFC ASCII-diagram convention,
// i.e. the on-the-wire layout is a big-endian bit stream.

export type FieldKind =
  | "uint" //   unsigned integer
  | "enum" //   integer with named values (treated as uint for codegen)
  | "flags" //  one or more flag bits (treated as uint for codegen)
  | "bytes" //  opaque fixed-length byte run (must be byte-aligned)
  | "variable"; // rest-of-buffer; must be the final field

export interface Field {
  name: string;
  /**
   * Width in bits. For `variable` fields this is only used for diagram layout
   * (the on-wire length is unbounded); codegen treats it as rest-of-buffer.
   */
  bitWidth: number;
  kind: FieldKind;
  /** Reserved for future signed-integer support; codegen is unsigned for now. */
  signed?: boolean;
  description?: string;
}

export interface HeaderSpec {
  name: string;
  /** Diagram width in bits (the classic RFC layout is 32). */
  rowBits: number;
  fields: Field[];
}

/** A field with its derived absolute bit offset and index. */
export interface PlacedField extends Field {
  bitOffset: number;
  index: number;
}
