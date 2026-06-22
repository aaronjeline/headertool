import type { HeaderSpec } from "../ir/index.ts";

// Classic TCP header per RFC 793: Data Offset(4) Reserved(6) and the six flag
// bits URG ACK PSH RST SYN FIN, matching the canonical ASCII diagram.
export const tcpHeader: HeaderSpec = {
  name: "TCP Header",
  rowBits: 32,
  fields: [
    { name: "Source Port", bitWidth: 16, kind: "uint" },
    { name: "Destination Port", bitWidth: 16, kind: "uint" },
    { name: "Sequence Number", bitWidth: 32, kind: "uint" },
    { name: "Acknowledgment Number", bitWidth: 32, kind: "uint" },
    { name: "Data Offset", bitWidth: 4, kind: "uint" },
    { name: "Reserved", bitWidth: 6, kind: "uint" },
    { name: "URG", bitWidth: 1, kind: "flags" },
    { name: "ACK", bitWidth: 1, kind: "flags" },
    { name: "PSH", bitWidth: 1, kind: "flags" },
    { name: "RST", bitWidth: 1, kind: "flags" },
    { name: "SYN", bitWidth: 1, kind: "flags" },
    { name: "FIN", bitWidth: 1, kind: "flags" },
    { name: "Window", bitWidth: 16, kind: "uint" },
    { name: "Checksum", bitWidth: 16, kind: "uint" },
    { name: "Urgent Pointer", bitWidth: 16, kind: "uint" },
    { name: "Options", bitWidth: 32, kind: "variable" },
  ],
};
