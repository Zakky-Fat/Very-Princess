import { describe, expect, it } from "vitest";
import { ipfsToHttp } from "./ipfs";

describe("ipfsToHttp", () => {
  it("converts raw CID and ipfs:// URI to HTTPS gateway URL", () => {
    expect(ipfsToHttp("QmHash123")).toBe(
      "https://cloudflare-ipfs.com/ipfs/QmHash123"
    );
    expect(ipfsToHttp("ipfs://QmHash123")).toBe(
      "https://cloudflare-ipfs.com/ipfs/QmHash123"
    );
  });

  it("returns empty string for null or undefined", () => {
    expect(ipfsToHttp(null)).toBe("");
    expect(ipfsToHttp(undefined)).toBe("");
  });
});
