import { describe, it, expect } from "vitest";
import { extractBits, insertBits } from "../src/ir/bits.ts";
import { place } from "../src/ir/index.ts";
import { tcpHeader } from "../src/fixtures/tcp.ts";

// A known 20-byte TCP header used across the bit-math and codegen tests.
export const TCP_BYTES = Uint8Array.from([
  0x1f, 0x90, 0x00, 0x50, // src=8080 dst=80
  0x12, 0x34, 0x56, 0x78, // seq
  0x9a, 0xbc, 0xde, 0xf0, // ack
  0x52, 0x18, // data offset=5, reserved, flags
  0x71, 0x10, // window
  0xab, 0xcd, // checksum
  0x00, 0x00, // urgent pointer
]);

describe("extractBits — canonical big-endian extraction", () => {
  it("reads byte-aligned multi-byte fields", () => {
    expect(extractBits(TCP_BYTES, 0, 16)).toBe(0x1f90n);
    expect(extractBits(TCP_BYTES, 16, 16)).toBe(0x0050n);
    expect(extractBits(TCP_BYTES, 32, 32)).toBe(0x12345678n);
    expect(extractBits(TCP_BYTES, 64, 32)).toBe(0x9abcdef0n);
  });

  it("reads a sub-byte high nibble (Data Offset)", () => {
    // byte 12 = 0x52 -> high nibble 0x5
    expect(extractBits(TCP_BYTES, 96, 4)).toBe(0x5n);
  });

  it("reads a field that straddles a byte boundary (Reserved, 6 bits @ 100)", () => {
    // bits 100..105 of 0x52 0x18 -> 0010 00 = 0x08
    expect(extractBits(TCP_BYTES, 100, 6)).toBe(0x08n);
  });

  it("reads individual flag bits", () => {
    // byte 13 = 0x18 = 0001 1000; flags occupy bits 106..111 -> URG..FIN
    expect(extractBits(TCP_BYTES, 106, 1)).toBe(0n); // URG
    expect(extractBits(TCP_BYTES, 107, 1)).toBe(1n); // ACK
    expect(extractBits(TCP_BYTES, 108, 1)).toBe(1n); // PSH
    expect(extractBits(TCP_BYTES, 109, 1)).toBe(0n); // RST
    expect(extractBits(TCP_BYTES, 110, 1)).toBe(0n); // SYN
    expect(extractBits(TCP_BYTES, 111, 1)).toBe(0n); // FIN
  });
});

describe("insertBits — round-trips with extractBits", () => {
  it("writes every TCP field back to the value it read", () => {
    for (const f of place(tcpHeader)) {
      if (f.kind === "variable") continue;
      const buf = TCP_BYTES.slice();
      const original = extractBits(buf, f.bitOffset, f.bitWidth);
      insertBits(buf, f.bitOffset, f.bitWidth, original);
      expect(buf).toEqual(TCP_BYTES); // unchanged when writing back the same value
      expect(extractBits(buf, f.bitOffset, f.bitWidth)).toBe(original);
    }
  });

  it("does not disturb neighboring bits when writing a straddling field", () => {
    const buf = TCP_BYTES.slice();
    insertBits(buf, 100, 6, 0x3fn); // set all of Reserved
    expect(extractBits(buf, 100, 6)).toBe(0x3fn);
    expect(extractBits(buf, 96, 4)).toBe(0x5n); // Data Offset untouched
    expect(extractBits(buf, 106, 6)).toBe(extractBits(TCP_BYTES, 106, 6)); // flags untouched
  });
});
