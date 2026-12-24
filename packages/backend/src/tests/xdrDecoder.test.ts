import { describe, expect, it } from "vitest";
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";
import {
  decodeI128ToBigInt,
  decodeI128ToString,
  decodeSorobanEvent,
  parseContractEvent,
  stroopsToXlm,
  xlmToStroops,
  type RawSorobanEvent,
} from "../utils/xdrDecoder.js";

describe("xdrDecoder", () => {
  it("decodes large i128 values without precision loss", () => {
    const bigAmount = 123_456_789_012_345_678_901_234n;
    const scVal = nativeToScVal(bigAmount, { type: "i128" });
    expect(decodeI128ToString(scVal)).toBe(bigAmount.toString());
    expect(decodeI128ToBigInt(scVal)).toBe(bigAmount);
  });

  it("converts between stroops and XLM accurately", () => {
    expect(stroopsToXlm(10_000_000n)).toBe("1.0000000");
    expect(stroopsToXlm("250000000")).toBe("25.0000000");
    expect(xlmToStroops("1.5")).toBe("15000000");
    expect(xlmToStroops(10)).toBe("100000000");
  });

  it("decodes and parses a PayoutAllocated Soroban event", () => {
    const rawEvent: RawSorobanEvent = {
      ledger: 42000,
      ledgerClosedAt: "2026-01-01T00:00:00Z",
      txHash: "abcdef1234567890",
      id: "000042000-0",
      pagingToken: "000042000-0",
      topic: [
        nativeToScVal("VeryPrincess", { type: "symbol" }).toXDR("base64"),
        nativeToScVal("PayoutAllocated", { type: "symbol" }).toXDR("base64"),
      ],
      value: xdr.ScVal.scvVec([
        nativeToScVal("stellar", { type: "symbol" }),
        nativeToScVal("GABC", { type: "string" }),
        nativeToScVal(50_000_000n, { type: "i128" }),
      ]).toXDR("base64"),
    };

    const decoded = decodeSorobanEvent(rawEvent);
    expect(decoded.eventName).toBe("PayoutAllocated");

    const parsed = parseContractEvent(decoded);
    expect(parsed).toEqual({
      eventName: "PayoutAllocated",
      ledger: 42000,
      ledgerClosedAt: "2026-01-01T00:00:00Z",
      txHash: "abcdef1234567890",
      orgId: "stellar",
      maintainer: "GABC",
      amount: "50000000",
    });
  });
});
