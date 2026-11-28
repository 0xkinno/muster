import { describe, expect, it } from "vitest";
import { REASONS } from "./errors";
import { normalizeName, fmtUnits, parseUnits6 } from "./name";

describe("reason sentences", () => {
  it("has one sentence for each hold reason", () => {
    for (const k of [1, 2, 3, 4]) expect(REASONS[k].sentence.length).toBeGreaterThan(20);
  });
});

describe("name normalisation", () => {
  it("lower cases and accepts a valid name", () => expect(normalizeName(" Tunde.QIE ")).toBe("tunde.qie"));
  it("rejects a missing suffix", () => expect(normalizeName("tunde")).toBeNull());
  it("rejects bad characters", () => { expect(normalizeName("tun de.qie")).toBeNull(); expect(normalizeName("tun_de.qie")).toBeNull(); });
  it("rejects an empty label", () => expect(normalizeName(".qie")).toBeNull());
  it("limits the label to 63", () => { expect(normalizeName("a".repeat(63) + ".qie")).not.toBeNull(); expect(normalizeName("a".repeat(64) + ".qie")).toBeNull(); });
});

describe("money, bigint only", () => {
  it("formats 6 decimals", () => { expect(fmtUnits(10_000n, 2)).toBe("0.01"); expect(fmtUnits(1_234_567n, 6)).toBe("1.234567"); expect(fmtUnits(0n)).toBe("0.00"); });
  it("parses exactly", () => { expect(parseUnits6("0.01")).toBe(10_000n); expect(parseUnits6("12")).toBe(12_000_000n); expect(parseUnits6("1.1234567")).toBeNull(); expect(parseUnits6("abc")).toBeNull(); });
  it("never loses a unit", () => expect(parseUnits6("0.000001")).toBe(1n));
});
