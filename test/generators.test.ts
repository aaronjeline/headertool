import { describe, it, expect } from "vitest";
import { renderAscii } from "../src/generators/ascii.ts";
import { generateC } from "../src/generators/c.ts";
import { generateVest } from "../src/generators/vest.ts";
import { place, validate, hasErrors } from "../src/ir/index.ts";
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

describe("Vest generator", () => {
  it("emits a big-endian struct combinator with packed sub-byte fields", () => {
    const v = generateVest(tcpHeader);
    expect(v).toContain("!BIG_ENDIAN");
    expect(v).toContain("tcp_header = {");
    expect(v).toContain("source_port: u16,");
    // Data Offset + Reserved + the six flag bits coalesce into one 16-bit field.
    expect(v).toContain("data_offset_reserved_urg_ack_psh_rst_syn_fin: u16,");
    expect(v).toContain("data_offset = (x >> 12) & 0xf");
    expect(v).toContain("options: Tail,");
  });

  it("packs IPv4 version/IHL into a u8 and flags/fragment-offset into a u16", () => {
    const v = generateVest(presets.find((p) => p.id === "ipv4")!.spec);
    expect(v).toContain("version_ihl: u8,");
    expect(v).toContain("flags_fragment_offset: u16,");
    expect(v).toContain("source_address: u32,");
  });

  it("emits no field wider than 64 bits and never splits a byte across two fields", () => {
    // The preset fixed headers are all byte-aligned, so the packer should never
    // need a bytes/over-64 fallback or leave a partial byte. Guards the grouping.
    for (const p of presets) {
      const fixedBits = place(p.spec)
        .filter((f) => f.kind !== "variable")
        .reduce((s, f) => s + f.bitWidth, 0);
      expect(fixedBits % 8, p.label).toBe(0);
      expect(generateVest(p.spec), p.label).not.toContain("cannot represent in Vest");
    }
  });

  it("matches the committed snapshot", () => {
    expect(generateVest(tcpHeader)).toMatchSnapshot();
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
