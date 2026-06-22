import { describe, it, expect } from "vitest";
import { renderAscii } from "../src/generators/ascii.ts";
import { generateC } from "../src/generators/c.ts";
import { validate, hasErrors } from "../src/ir/index.ts";
import { tcpHeader, presets } from "../src/fixtures/index.ts";

describe("ASCII generator", () => {
  it("places both 16-bit ports on the first row", () => {
    const lines = renderAscii(tcpHeader).split("\n");
    const portRow = lines.find((l) => l.includes("Source Port"))!;
    expect(portRow).toContain("Source Port");
    expect(portRow).toContain("Destination Port");
  });

  it("emits a separator the same width as the body rows", () => {
    const lines = renderAscii(tcpHeader).split("\n");
    const sep = lines.find((l) => l.startsWith("+-+"))!;
    const body = lines.find((l) => l.includes("Source Port"))!;
    expect(sep.length).toBe(body.length);
    expect(sep.length).toBe(1 + 2 * tcpHeader.rowBits);
  });

  it("matches the committed snapshot", () => {
    expect(renderAscii(tcpHeader)).toMatchSnapshot();
  });
});

describe("C generator", () => {
  it("produces a fixed-size struct and accessors", () => {
    const c = generateC(tcpHeader);
    expect(c).toContain("typedef struct {");
    expect(c).toContain("uint8_t raw[20];"); // 160 fixed bits
    expect(c).toContain("tcp_header_source_port_get");
    expect(c).toContain("tcp_header_data_offset_get");
    expect(c).toContain("tcp_header_options(const uint8_t *packet)"); // variable field
  });

  it("matches the committed snapshot", () => {
    expect(generateC(tcpHeader)).toMatchSnapshot();
  });
});

describe("validation", () => {
  it("accepts the TCP fixture without errors", () => {
    expect(hasErrors(validate(tcpHeader))).toBe(false);
  });

  it("accepts every preset without errors", () => {
    for (const p of presets) expect(hasErrors(validate(p.spec)), p.label).toBe(false);
  });

  it("flags a variable field that is not last", () => {
    const bad = {
      ...tcpHeader,
      fields: [{ name: "Tail", bitWidth: 32, kind: "variable" as const }, ...tcpHeader.fields],
    };
    expect(hasErrors(validate(bad))).toBe(true);
  });
});
