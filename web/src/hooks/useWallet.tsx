import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createWalletClient, custom, type WalletClient } from "viem";
import { addChainParams, chain } from "../lib/chain";

/** EIP-6963 provider announcement. QIE Wallet announces rdns "me.qiewallet". We never detect by isMetaMask. */
export interface Eip1193 { request(a: { method: string; params?: unknown }): Promise<unknown>; on?(e: string, f: (...a: any[]) => void): void; removeListener?(e: string, f: (...a: any[]) => void): void }
export interface Announced { info: { uuid: string; name: string; icon: string; rdns: string }; provider: Eip1193 }

const KEY = "muster.wallet.rdns";
const QIE_RDNS = "me.qiewallet";

interface Ctx {
  wallets: Announced[];
  active: Announced | null;
  account: `0x${string}` | null;
  chainId: number | null;
  wrongNetwork: boolean;
  walletClient: WalletClient | null;
  connecting: boolean;
  error: string | null;
  hasQieWallet: boolean;
  connect(w: Announced): Promise<void>;
  disconnect(): void;
  switchToQie(): Promise<void>;
}
const WalletCtx = createContext<Ctx | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallets, setWallets] = useState<Announced[]>([]);
  const [active, setActive] = useState<Announced | null>(null);
  const [account, setAccount] = useState<`0x${string}` | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handlers = useRef<{ p: Eip1193; acc: (a: string[]) => void; ch: (c: string) => void } | null>(null);

  useEffect(() => {
    const seen = new Map<string, Announced>();
    const onAnnounce = (e: Event) => {
      const d = (e as CustomEvent<Announced>).detail;
      if (!d?.info?.uuid) return;
      seen.set(d.info.uuid, d);
      const list = [...seen.values()].sort((a, b) => (b.info.rdns === QIE_RDNS ? 1 : 0) - (a.info.rdns === QIE_RDNS ? 1 : 0));
      setWallets(list);
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    return () => window.removeEventListener("eip6963:announceProvider", onAnnounce);
  }, []);

  const detach = () => {
    const h = handlers.current;
    if (h) { h.p.removeListener?.("accountsChanged", h.acc); h.p.removeListener?.("chainChanged", h.ch); }
    handlers.current = null;
  };

  const attach = useCallback(async (w: Announced, accounts: string[]) => {
    detach();
    setActive(w);
    setAccount((accounts[0] as `0x${string}`) ?? null);
    const cid = (await w.provider.request({ method: "eth_chainId" })) as string;
    setChainId(parseInt(cid, 16));
    const acc = (a: string[]) => setAccount((a[0] as `0x${string}`) ?? null);
    const ch = (c: string) => setChainId(parseInt(c, 16));
    w.provider.on?.("accountsChanged", acc);
    w.provider.on?.("chainChanged", ch);
    handlers.current = { p: w.provider, acc, ch };
  }, []);

  // Quiet reconnect, only for a wallet that already authorised this site.
  useEffect(() => {
    let rdns: string | null = null;
    try { rdns = localStorage.getItem(KEY); } catch {}
    if (!rdns) return;
    const w = wallets.find((x) => x.info.rdns === rdns);
    if (!w || active) return;
    w.provider.request({ method: "eth_accounts" }).then((a) => { if ((a as string[]).length) attach(w, a as string[]); }).catch(() => {});
  }, [wallets, active, attach]);

  const connect = useCallback(async (w: Announced) => {
    setConnecting(true); setError(null);
    try {
      const accounts = (await w.provider.request({ method: "eth_requestAccounts" })) as string[];
      await attach(w, accounts);
      try { localStorage.setItem(KEY, w.info.rdns); } catch {}
    } catch (e) {
      setError(/reject|denied/i.test(String((e as Error).message)) ? "You closed the connection request." : "Could not connect to the wallet.");
    } finally { setConnecting(false); }
  }, [attach]);

  const disconnect = useCallback(() => {
    detach();
    setActive(null); setAccount(null); setChainId(null);
    try { localStorage.removeItem(KEY); } catch {}
  }, []);

  const switchToQie = useCallback(async () => {
    if (!active) return;
    const hexId = `0x${chain.id.toString(16)}`;
    try {
      await active.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
    } catch {
      await active.provider.request({ method: "wallet_addEthereumChain", params: [addChainParams] });
    }
    const cid = (await active.provider.request({ method: "eth_chainId" })) as string;
    setChainId(parseInt(cid, 16));
  }, [active]);

  const walletClient = useMemo(
    () => (active && account ? createWalletClient({ account, chain, transport: custom(active.provider) }) : null),
    [active, account],
  );

  const value: Ctx = {
    wallets, active, account, chainId, walletClient, connecting, error,
    wrongNetwork: chainId !== null && chainId !== chain.id,
    hasQieWallet: wallets.some((w) => w.info.rdns === QIE_RDNS),
    connect, disconnect, switchToQie,
  };
  return <WalletCtx.Provider value={value}>{children}</WalletCtx.Provider>;
}

export function useWallet(): Ctx {
  const c = useContext(WalletCtx);
  if (!c) throw new Error("WalletProvider missing");
  return c;
}
