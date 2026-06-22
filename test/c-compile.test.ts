import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateC } from "../src/generators/c.ts";
import { extractBits, place, snakeCase } from "../src/ir/index.ts";
import type { HeaderSpec } from "../src/ir/index.ts";
import { tcpHeader, udpHeader, ipv4Header } from "../src/fixtures/index.ts";

function haveCC(): boolean {
  try {
    execFileSync("cc", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

// Compiles a header's generated C and checks every getter against the reference
// extractBits, proving the emitted shift/mask math equals the spec semantics on
// a real compiler. Also checks one setter round-trips.
function compileAndCheck(spec: HeaderSpec) {
  const intFields = place(spec).filter((f) => f.kind !== "variable");
  const prefix = snakeCase(spec.name);
  const fixedBytes = Math.ceil(intFields.reduce((s, f) => s + f.bitWidth, 0) / 8);

  // Deterministic, varied test bytes.
  const bytes = Uint8Array.from({ length: fixedBytes }, (_, i) => (i * 37 + 13) & 0xff);
  const bytesLiteral = Array.from(bytes).map((b) => "0x" + b.toString(16).padStart(2, "0")).join(", ");

  const prints = intFields
    .map((f) => `    printf("%llu\\n", (unsigned long long)${prefix}_${snakeCase(f.name)}_get(&h));`)
    .join("\n");

  const first = intFields[0];
  const setVal = 0x5n;
  const program = `${generateC(spec)}
#include <stdio.h>
#include <string.h>
int main(void) {
    ${prefix}_t h;
    unsigned char bytes[] = { ${bytesLiteral} };
    memcpy(h.raw, bytes, sizeof bytes);
${prints}
    ${prefix}_${snakeCase(first.name)}_set(&h, ${setVal});
    printf("%llu\\n", (unsigned long long)${prefix}_${snakeCase(first.name)}_get(&h));
    return 0;
}
`;

  const dir = mkdtempSync(join(tmpdir(), "headertool-"));
  const src = join(dir, "gen.c");
  const bin = join(dir, "gen");
  writeFileSync(src, program);
  execFileSync("cc", ["-std=c11", "-Wall", "-O2", src, "-o", bin]);
  const out = execFileSync(bin, { encoding: "utf8" }).trim().split("\n");

  intFields.forEach((f, i) => {
    expect(BigInt(out[i]), `${spec.name} getter for ${f.name}`).toBe(extractBits(bytes, f.bitOffset, f.bitWidth));
  });
  const mask = (1n << BigInt(first.bitWidth)) - 1n;
  expect(BigInt(out[intFields.length]), `${spec.name} setter round-trip`).toBe(setVal & mask);
}

describe.runIf(haveCC())("generated C compiles and matches the reference", () => {
  for (const spec of [tcpHeader, udpHeader, ipv4Header]) {
    it(`${spec.name}: every getter agrees with extractBits, and a setter round-trips`, () => {
      compileAndCheck(spec);
    });
  }
});
