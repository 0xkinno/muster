import raw from "../generated/facts.json";
export interface ProofTx { label: string; hash: string; status: string; url: string | null }
export interface ProofScenario { id: string; title: string; expectMuster: string; expectNaive: string; pass: boolean | null; txs: ProofTx[]; observed: Record<string, any>; notes: string[] }
export interface Facts { generatedAt: string | null; mainnet: null | { network: string; muster: string; naive: string; scenarios: ProofScenario[]; summary: Record<string, any> } }
export const FACTS = raw as unknown as Facts;
