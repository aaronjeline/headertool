# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

An interactive web tool for drawing packet headers (RFC-style bit diagrams) and
generating C struct accessors from them. React + Vite + TypeScript, no UI
framework — styling is inline + one `editor.css`. Deployed to GitHub Pages on
push to `main` (`.github/workflows/deploy.yml`), served under base path
`/headertool/`.

## Commands

```sh
npm run dev          # Vite dev server
npm test             # vitest run (one-shot)
npm run test:watch   # vitest watch
npm run typecheck    # tsc --noEmit
npm run build        # tsc -b && vite build
npx vitest run test/bits.test.ts           # single test file
npx vitest run -t "every getter agrees"    # single test by name
```

The C compile test (`test/c-compile.test.ts`) is gated on a `cc` compiler being
present (`describe.runIf(haveCC())`) — it silently skips when `cc` is absent, so
"tests pass" locally does not guarantee that cross-check ran.

## Architecture

The **Field IR** (`src/ir`) is the single source of truth; everything else is a
pure function of it. Key invariant: a header is an *ordered* list of fields and
bit offsets are **derived** from order + widths via `place()` — fields are
contiguous by construction, so there are never gaps or overlaps to validate.
"Reserved" space is just a field named "Reserved". Data flows one way:

```
HeaderSpec (IR)  ──place()──>  PlacedField[]  ──>  generators (ascii, c)
                 ──validate()──>  Diagnostic[]
   ▲
   │ edited by GridEditor / Inspector via useHistory
```

### Bit-order convention (critical)

Bits are numbered **MSB-first within each byte, bytes in transmission order** —
the on-wire layout is a big-endian bit stream, matching the RFC ASCII-diagram
convention. `src/ir/bits.ts` (`extractBits` / `insertBits`, using `bigint` for
exact widths up to 64) is the **reference semantics that every generator must
match**. The C generator's shift/mask math in `src/generators/c.ts` deliberately
mirrors `bits.ts` line-for-line; `test/c-compile.test.ts` compiles the emitted C
and asserts each getter equals `extractBits` on a real compiler. When changing
bit math, change `bits.ts` and `c.ts` together and run the compile test.

The C generator emits explicit shift/mask accessors over a `uint8_t raw[]` array
on purpose — **not** native C bitfields, whose layout is implementation-defined.
Don't "simplify" to native bitfields.

### Editor

`src/App.tsx` is the shell. State lives in `useHistory` (`src/editor/useHistory.ts`),
a past/present/future reducer with three distinct mutators that you must use
correctly:
- `set` / `commit` — a discrete, undoable change.
- `replace` / `live` — mutates the present **without** a history step (per-frame
  drag feedback).
- `checkpoint` — snapshots before a transient drag sequence so the whole drag is
  a single undo.

`GridEditor.tsx` handles draw/drag/resize/reorder interactions; `Inspector.tsx`
edits the selected field. The editor is expected to feel polished — undo/redo,
Escape/click-outside to deselect, and live drag feedback are baseline, not extras.

### Generators

`src/generators/ascii.ts` (RFC diagram), `c.ts` (C accessors), and `vest.ts`
(Vest DSL). All are pure `HeaderSpec -> string`. `test/generators.test.ts`
snapshots their output (`test/__snapshots__/`) — run `npx vitest -u` to update
snapshots after an intentional output change.

The Vest generator emits a `.vest` *spec*, not Rust — Vest
(github.com/secure-foundations/vest) compiles the spec into a formally verified
Rust parser/serializer, so emitting the DSL keeps verification in the loop. Vest
has **no bit-level fields** (integer combinators are whole bytes: u8/u16/u24/
u32/u64), so `vest.ts` coalesces each run of sub-byte fields into the smallest
covering integer combinator and documents the packed sub-fields (shift + mask)
in comments. Vest's `!BIG_ENDIAN` directive matches headertool's MSB-first wire
convention, so no bit reordering is needed. There is no compile cross-check
(unlike `c-compile.test.ts`) because that needs the Rust+Verus+vest toolchain.

## Conventions

- **Imports use explicit `.ts` / `.tsx` extensions** (`allowImportingTsExtensions`).
  Match this — extensionless relative imports will not typecheck.
- `tsc` is strict with `noUnusedLocals` / `noUnusedParameters`; unused symbols
  are build errors.
- Fixtures (`src/fixtures/{tcp,udp,ipv4}.ts`) double as editor presets and test
  inputs — keep them valid against `validate()`.

## Status / roadmap

IR, ASCII, C, Vest, and the editor are in place and tested. Not yet built: Rust
generation, enum/flags/signedness codegen (the IR has `signed?` and `enum`/
`flags` kinds but codegen — including Vest — treats them all as unsigned uint),
variable-length beyond rest-of-buffer, and RFC-ASCII import / Kaitai `.ksy`
export.
