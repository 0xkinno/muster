// Reads contracts/deployments/<chainId>.json at build time. Env vars only override. VITE_CHAIN picks mainnet or fork.
import mainnetJson from "../generated/deployment-1990.json";

type Deployment = { chainId: number; muster: `0x${string}`; naive: `0x${string}`; deployBlock: number; deployTx: string; owner: string; qie: Record<string, `0x${string}`> };

const forkFiles = import.meta.glob("../generated/deployment-31990.json", { eager: true, import: "default" }) as Record<string, Deployment>;
const forkJson = Object.values(forkFiles)[0];

export const MODE: "mainnet" | "fork" = (import.meta.env.VITE_CHAIN as string) === "fork" ? "fork" : "mainnet";
const base: Deployment = MODE === "fork" && forkJson ? forkJson : (mainnetJson as unknown as Deployment);

export const DEPLOYMENT = {
  chainId: base.chainId,
  muster: ((import.meta.env.VITE_MUSTER_ADDRESS as string) || base.muster) as `0x${string}`,
  naive: base.naive,
  deployBlock: BigInt((import.meta.env.VITE_DEPLOY_BLOCK as string) || base.deployBlock),
  deployTx: base.deployTx,
  qie: base.qie,
};

export const TEAM_WALLETS: string[] = ((import.meta.env.VITE_TEAM_WALLETS as string) || "")
  .split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
