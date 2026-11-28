// Injected into the page before any script runs. A mock QIE Wallet announced over EIP-6963 with rdns me.qiewallet.
// It reproduces the real extension's gas estimate bug: when a transaction has no explicit gas it estimates WITHOUT the
// sender, which fails for sender dependent calls. The app must therefore always send explicit gas.
(() => {
  const RPC = window.__MOCK_RPC__ || "http://127.0.0.1:8545";
  const FORK_ID = "0x7cf6"; // 31990
  const known = new Set(["0x1"]); // QIE Mainnet fork unknown until added
  let prior = []; try { prior = JSON.parse(sessionStorage.getItem("__sent") || "[]"); } catch {}
  const state = { account: null, authorized: false, chainId: "0x1", sent: prior, estimates: [] };
  const L = {};
  const emit = (e, a) => (L[e] || []).forEach((f) => f(a));
  const rpc = async (method, params) => {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }) });
    const j = await r.json();
    if (j.error) { const e = new Error(j.error.message); e.code = j.error.code; e.data = j.error.data; throw e; }
    return j.result;
  };
  const provider = {
    isMetaMask: false,
    async request({ method, params = [] }) {
      switch (method) {
        case "eth_requestAccounts": state.authorized = true; return [state.account];
        case "eth_accounts": return state.authorized ? [state.account] : [];
        case "eth_chainId": return state.chainId;
        case "net_version": return String(parseInt(state.chainId, 16));
        case "wallet_switchEthereumChain": {
          const id = params[0].chainId;
          if (!known.has(id)) { const e = new Error("Unrecognized chain ID"); e.code = 4902; throw e; }
          state.chainId = id; emit("chainChanged", id); return null;
        }
        case "wallet_addEthereumChain": {
          const p = params[0];
          if (!p.chainId || !p.rpcUrls?.length || !p.nativeCurrency) throw new Error("bad add chain payload");
          known.add(p.chainId); state.addedChain = p; state.chainId = p.chainId; emit("chainChanged", p.chainId); return null;
        }
        case "eth_estimateGas": {
          // the bug: the sender is dropped
          const { from, ...rest } = params[0] || {};
          state.estimates.push({ droppedFrom: from });
          return rpc("eth_estimateGas", [rest]);
        }
        case "eth_sendTransaction": {
          const tx = { ...params[0], from: state.account };
          if (!tx.gas) {
            const { from, ...rest } = tx;
            const est = await rpc("eth_estimateGas", [rest]); // fails for approve and transferFrom based calls
            tx.gas = est;
          }
          state.sent.push({ to: tx.to, gas: tx.gas, hadExplicitGas: !!params[0].gas });
          try { sessionStorage.setItem("__sent", JSON.stringify(state.sent)); } catch {}
          return rpc("eth_sendTransaction", [tx]);
        }
        case "personal_sign": case "eth_signTypedData_v4": return "0x" + "11".repeat(65);
        default: return rpc(method, params);
      }
    },
    on(e, f) { (L[e] = L[e] || []).push(f); },
    removeListener(e, f) { L[e] = (L[e] || []).filter((x) => x !== f); },
  };
  window.__mock = {
    state,
    setAccount(a) { state.account = a; emit("accountsChanged", [a]); },
    setChain(id) { state.chainId = id; emit("chainChanged", id); },
    forkId: FORK_ID,
  };
  const info = { uuid: "mock-qie-wallet", name: "QIE Wallet", rdns: "me.qiewallet", icon: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28'><rect width='28' height='28' rx='6' fill='%235B3FD6'/></svg>" };
  const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info, provider }) }));
  window.addEventListener("eip6963:requestProvider", announce);
  announce();
})();
