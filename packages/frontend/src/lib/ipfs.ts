/**
 * Resolves an IPFS CID or ipfs:// URL to a public HTTP gateway URL.
 * Used to render images in standard <img> tags.
 */
export function ipfsToHttp(cid: string | undefined | null): string {
  if (!cid) return "";
  const cleanCid = cid.replace(/^ipfs:\/\//, "");
  return `https://cloudflare-ipfs.com/ipfs/${cleanCid}`;
}
