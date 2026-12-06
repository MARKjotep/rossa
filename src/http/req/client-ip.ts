import { isIP } from "node:net";
import type { SocketAddress } from "bun";

/** Trust must be limited to proxies controlled by the deployment. */
export interface TrustProxyPolicy {
  trust: (address: string) => boolean;
  /** Maximum number of forwarded addresses to traverse. */
  maxHops: number;
}

export function resolveClientIP(peer: SocketAddress | null, forwarded: string | null, policy?: TrustProxyPolicy): SocketAddress | null {
  if (!peer || !policy || !forwarded || !isIP(peer.address)) return peer;
  const chain = forwarded.split(",").map((part) => part.trim());
  // Reject the whole header if any element is malformed, including empty entries.
  if (chain.some((address) => !isIP(address))) return peer;
  let address = peer.address;
  for (let i = chain.length - 1, hops = 0; i >= 0 && hops < policy.maxHops; i--, hops++) {
    if (!policy.trust(address)) break;
    address = chain[i]!;
  }
  return address === peer.address ? peer : { ...peer, address, family: isIP(address) === 4 ? "IPv4" : "IPv6" };
}
