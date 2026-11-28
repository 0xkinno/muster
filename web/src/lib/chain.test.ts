import { describe, expect, it } from "vitest";
import { addChainFor, qieMainnet } from "./chain";

describe("add network payload", () => {
  const p = addChainFor(qieMainnet);
  it("is QIE Mainnet, chain 1990", () => { expect(p.chainId).toBe("0x7c6"); expect(p.chainName).toBe("QIE Mainnet"); });
  it("uses QIE as an 18 decimal native currency", () => expect(p.nativeCurrency).toEqual({ name: "QIE", symbol: "QIE", decimals: 18 }));
  it("lists all four public RPCs and the explorer", () => { expect(p.rpcUrls).toHaveLength(4); expect(p.blockExplorerUrls[0]).toBe("https://mainnet.qie.digital"); });
});
