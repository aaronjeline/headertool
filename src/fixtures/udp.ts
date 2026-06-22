import type { HeaderSpec } from "../ir/index.ts";

// UDP header per RFC 768 — the simplest classic header, 8 bytes.
export const udpHeader: HeaderSpec = {
  name: "UDP Header",
  rowBits: 32,
  fields: [
    { name: "Source Port", bitWidth: 16, kind: "uint" },
    { name: "Destination Port", bitWidth: 16, kind: "uint" },
    { name: "Length", bitWidth: 16, kind: "uint" },
    { name: "Checksum", bitWidth: 16, kind: "uint" },
  ],
};
