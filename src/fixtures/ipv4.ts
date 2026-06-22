import type { HeaderSpec } from "../ir/index.ts";

// IPv4 header per RFC 791 — exercises sub-byte fields (Version/IHL), a
// bit-straddling Fragment Offset, flag bits, and a trailing variable Options.
export const ipv4Header: HeaderSpec = {
  name: "IPv4 Header",
  rowBits: 32,
  fields: [
    { name: "Version", bitWidth: 4, kind: "uint" },
    { name: "IHL", bitWidth: 4, kind: "uint" },
    { name: "Type of Service", bitWidth: 8, kind: "uint" },
    { name: "Total Length", bitWidth: 16, kind: "uint" },
    { name: "Identification", bitWidth: 16, kind: "uint" },
    { name: "Flags", bitWidth: 3, kind: "flags" },
    { name: "Fragment Offset", bitWidth: 13, kind: "uint" },
    { name: "Time to Live", bitWidth: 8, kind: "uint" },
    { name: "Protocol", bitWidth: 8, kind: "uint" },
    { name: "Header Checksum", bitWidth: 16, kind: "uint" },
    { name: "Source Address", bitWidth: 32, kind: "uint" },
    { name: "Destination Address", bitWidth: 32, kind: "uint" },
    { name: "Options", bitWidth: 32, kind: "variable" },
  ],
};
