import { describe, it, expect } from "vitest";
import { parseAscii } from "../src/parsers/ascii.ts";
import { renderAscii } from "../src/generators/ascii.ts";
import { tcpHeader, presets } from "../src/fixtures/index.ts";
import type { HeaderSpec } from "../src/ir/index.ts";

// A spec whose labels all fit in their cells (no truncation needed).
const simpleSpec: HeaderSpec = {
  name: "Simple",
  rowBits: 16,
  fields: [
    { name: "Type", bitWidth: 4, kind: "uint" },
    { name: "Len", bitWidth: 4, kind: "uint" },
    { name: "Value", bitWidth: 8, kind: "uint" },
  ],
};

describe("parseAscii", () => {
  it("round-trips field widths for all presets", () => {
    for (const preset of presets) {
      const rendered = renderAscii(preset.spec);
      const result = parseAscii(rendered);
      expect(result.ok, `${preset.label}: ${!result.ok ? result.error : ""}`).toBe(true);
      if (!result.ok) continue;
      const widths = result.spec.fields.map((f) => f.bitWidth);
      const expected = preset.spec.fields.map((f) => f.bitWidth);
      expect(widths, `${preset.label} field widths`).toEqual(expected);
    }
  });

  it("round-trips names when labels fit in their cells", () => {
    const rendered = renderAscii(simpleSpec);
    const result = parseAscii(rendered);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.spec.name).toBe("Simple");
    expect(result.spec.rowBits).toBe(16);
    expect(result.spec.fields.map((f) => f.name)).toEqual(["Type", "Len", "Value"]);
    expect(result.spec.fields.map((f) => f.bitWidth)).toEqual([4, 4, 8]);
  });

  it("round-trips widths for TCP even though some labels are truncated", () => {
    const rendered = renderAscii(tcpHeader);
    const result = parseAscii(rendered);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.spec.fields.map((f) => f.bitWidth)).toEqual(
      tcpHeader.fields.map((f) => f.bitWidth),
    );
  });

  it("returns ok:false for empty input", () => {
    expect(parseAscii("").ok).toBe(false);
  });

  it("returns ok:false when there is no separator line", () => {
    expect(parseAscii("just some text\nno diagram here").ok).toBe(false);
  });

  it("picks up the header name from the first non-structural line", () => {
    const result = parseAscii(renderAscii(simpleSpec));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.spec.name).toBe("Simple");
  });

  it("defaults to 'Header' when no name line is present", () => {
    // Strip name + blank line so the first line is the ruler.
    const withoutName = renderAscii(simpleSpec).split("\n").slice(2).join("\n");
    const result = parseAscii(withoutName);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.spec.name).toBe("Header");
  });
});
