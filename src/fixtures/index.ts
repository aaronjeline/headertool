import type { HeaderSpec } from "../ir/index.ts";
import { tcpHeader } from "./tcp.ts";
import { udpHeader } from "./udp.ts";
import { ipv4Header } from "./ipv4.ts";

export { tcpHeader, udpHeader, ipv4Header };

export interface Preset {
  id: string;
  label: string;
  spec: HeaderSpec;
}

export const presets: Preset[] = [
  { id: "tcp", label: "TCP", spec: tcpHeader },
  { id: "udp", label: "UDP", spec: udpHeader },
  { id: "ipv4", label: "IPv4", spec: ipv4Header },
];
