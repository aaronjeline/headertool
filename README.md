# headertool

Interactive tool for drawing packet headers (RFC-style bit diagrams) and
generating C / Rust struct definitions from them.

## Status

Scaffold. The core is in place and tested; the drag-and-drop editor is next.

- **IR** (`src/ir`) — the single source of truth: an ordered list of fields with
  derived bit offsets. Bits are numbered MSB-first, big-endian on the wire,
  matching the RFC diagram convention.
- **Bit math** (`src/ir/bits.ts`) — `extractBits` / `insertBits`, the reference
  semantics every generator must match.
- **Generators** (`src/generators`) — `ascii` (RFC diagram) and `c` (portable,
  dependency-free accessors with explicit shift/mask; no implementation-defined
  C bitfield layout). Rust is next.
- **Validation** (`src/ir/validate.ts`) — names, widths, variable-field
  placement, byte alignment.
- **App** (`src/App.tsx`) — placeholder shell showing the TCP fixture.

## Develop

```sh
npm install
npm run dev        # Vite dev server
npm test           # vitest: bit math, generators, and a real cc compile-and-run cross-check
npm run typecheck
```

The C compile test runs only if a `cc` compiler is available.

## Roadmap

1. **MVP** — grid editor (draw/drag/resize/auto-flow) → IR → ASCII + C. *(IR, ASCII, C, tests done.)*
2. **Phase 2** — Rust generation; enum/flags/signedness annotation UI; variable-length support; more compile-and-run goldens.
3. **Phase 3** — paste-RFC-ASCII import; Kaitai `.ksy` export; opt-in native bitfields; round-trip checks.
