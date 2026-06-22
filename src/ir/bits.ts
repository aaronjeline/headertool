// Big-endian, MSB-first bit extraction/insertion — the reference semantics that
// every code generator must match. These operate on a byte buffer treated as a
// continuous bit stream where bit 0 is the MSB of byte 0 (the RFC convention).
//
// `bigint` is used so widths up to 64 are exact regardless of JS number limits.

function span(bitOffset: number, bitWidth: number): { first: number; last: number } {
  return {
    first: bitOffset >> 3,
    last: (bitOffset + bitWidth - 1) >> 3,
  };
}

/** Read a `bitWidth`-bit unsigned value starting at absolute `bitOffset`. */
export function extractBits(buf: Uint8Array, bitOffset: number, bitWidth: number): bigint {
  if (bitWidth <= 0) return 0n;
  const { first, last } = span(bitOffset, bitWidth);
  let acc = 0n;
  for (let b = first; b <= last; b++) acc = (acc << 8n) | BigInt(buf[b] ?? 0);
  const totalSpanBits = (last - first + 1) * 8;
  // bits to the right of our field within the assembled value
  const rightPad = BigInt(totalSpanBits - ((bitOffset - first * 8) + bitWidth));
  const mask = (1n << BigInt(bitWidth)) - 1n;
  return (acc >> rightPad) & mask;
}

/** Write `value` (low `bitWidth` bits) into `buf` starting at absolute `bitOffset`. */
export function insertBits(
  buf: Uint8Array,
  bitOffset: number,
  bitWidth: number,
  value: bigint,
): void {
  if (bitWidth <= 0) return;
  const { first, last } = span(bitOffset, bitWidth);
  let acc = 0n;
  for (let b = first; b <= last; b++) acc = (acc << 8n) | BigInt(buf[b] ?? 0);
  const totalSpanBits = (last - first + 1) * 8;
  const rightPad = BigInt(totalSpanBits - ((bitOffset - first * 8) + bitWidth));
  const mask = (1n << BigInt(bitWidth)) - 1n;
  acc = (acc & ~(mask << rightPad)) | ((value & mask) << rightPad);
  for (let b = last; b >= first; b--) {
    buf[b] = Number(acc & 0xffn);
    acc >>= 8n;
  }
}
