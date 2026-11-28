import { createPublicClient, defineChain, fallback, http } from "viem";
import { MODE } from "../config/deployments";

export const qieMainnet = defineChain({
  id: 1990,
  name: "QIE Mainnet",
  nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: { default: { http: [1, 2, 3, 4].map((i) => `https://rpc${i}mainnet.qie.digital/`) } },
  blockExplorers: { default: { name: "QIE Explorer", url: "https://mainnet.qie.digital" } },
});

export const qieFork = defineChain({
  id: 31990,
  name: "QIE Mainnet fork",
  nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
});

export const chain = MODE === "fork" ? qieFork : qieMainnet;
export const EXPLORER = "https://mainnet.qie.digital";

/** Rotates to the next RPC on network errors only. A revert is an answer and is never retried elsewhere. */
export const publicClient = createPublicClient({
  chain,
  transport: fallback(chain.rpcUrls.default.http.map((u) => http(u, { timeout: 20_000, retryCount: 1 })), { rank: false }),
});

export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const addrUrl = (a: string) => `${EXPLORER}/address/${a}`;

/** The wallet_addEthereumChain payload. */
export const addChainParams = {
  chainId: `0x${qieMainnet.id.toString(16)}`,
  chainName: qieMainnet.name,
  nativeCurrency: qieMainnet.nativeCurrency,
  rpcUrls: qieMainnet.rpcUrls.default.http,
  blockExplorerUrls: [EXPLORER],
};
