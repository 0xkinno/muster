import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { encodeFunctionData, parseEventLogs, toHex, type Abi, type TransactionReceipt } from "viem";
import { publicClient } from "../lib/chain";
import { explain } from "../lib/errors";
import { musterAbi } from "../abi/muster";
import { useWallet } from "./useWallet";

export type RowState = "waiting" | "wallet" | "pending" | "done" | "failed";
export interface Row { label: string; state: RowState; hash?: string; error?: string }
export interface Step { label: string; address: `0x${string}`; abi: Abi | readonly unknown[]; functionName: string; args: readonly unknown[]; value?: bigint }
export interface SheetState { open: boolean; title: string; rows: Row[]; summary?: string; error?: string }

interface Ctx { sheet: SheetState; close(): void; run(title: string, steps: Step[], summarise?: (r: TransactionReceipt[]) => string): Promise<TransactionReceipt[] | null> }
const TxCtx = createContext<Ctx | null>(null);

/**
 * One write hook for the whole app. For every step it follows the QIE Wallet workaround:
 * 1. simulate with the real sender, so a refusal is decoded into one sentence before the wallet opens,
 * 2. estimate gas with our own client and the real sender (QIE Wallet drops `from` when it estimates),
 * 3. send through the wallet with explicit gas (estimate x 1.3) so the wallet never estimates.
 */
export function TxProvider({ children }: { children: ReactNode }) {
  const { walletClient, account } = useWallet();
  const [sheet, setSheet] = useState<SheetState>({ open: false, title: "", rows: [] });
  const close = useCallback(() => setSheet((s) => ({ ...s, open: false })), []);

  const run: Ctx["run"] = useCallback(async (title, steps, summarise) => {
    if (!walletClient || !account) { setSheet({ open: true, title, rows: [], error: "Connect a wallet first." }); return null; }
    const rows: Row[] = steps.map((s) => ({ label: s.label, state: "waiting" }));
    const push = (summary?: string, error?: string) => setSheet({ open: true, title, rows: rows.map((r) => ({ ...r })), summary, error });
    push();
    const receipts: TransactionReceipt[] = [];
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      try {
        const base = { account, address: s.address, abi: s.abi as Abi, functionName: s.functionName, args: s.args as unknown[], value: s.value } as const;
        await publicClient.simulateContract(base as never);
        // Raw eth_estimateGas with the real sender. viem's own estimate came back at about half of what a contract call
        // needs on QIE mainnet, which made transactions run out of gas, so the raw node answer is used with a 30% margin.
        const data = encodeFunctionData({ abi: s.abi as Abi, functionName: s.functionName, args: s.args as unknown[] });
        const est = BigInt((await publicClient.request({ method: "eth_estimateGas", params: [{ from: account, to: s.address, data, ...(s.value ? { value: toHex(s.value) } : {}) }] })) as string);
        rows[i].state = "wallet"; push();
        const hash = await walletClient.writeContract({ ...base, chain: walletClient.chain, gas: (est * 130n) / 100n } as never);
        rows[i].state = "pending"; rows[i].hash = hash; push();
        const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
        if (receipt.status !== "success") throw new Error("The transaction failed on chain.");
        rows[i].state = "done"; receipts.push(receipt); push();
      } catch (e) {
        rows[i].state = "failed"; rows[i].error = explain(e); push(undefined, rows[i].error);
        return null;
      }
    }
    push(summarise ? summarise(receipts) : "Done.");
    return receipts;
  }, [walletClient, account]);

  return <TxCtx.Provider value={{ sheet, close, run }}>{children}</TxCtx.Provider>;
}

export function useTx(): Ctx {
  const c = useContext(TxCtx);
  if (!c) throw new Error("TxProvider missing");
  return c;
}

/** Decodes Muster events from receipts. */
export function musterEvents(receipts: TransactionReceipt[]) {
  return receipts.flatMap((r) => parseEventLogs({ abi: musterAbi, logs: r.logs, strict: false }));
}
