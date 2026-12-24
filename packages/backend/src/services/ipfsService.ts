import axios from "axios";
import FormData from "form-data";
import { PINATA_API_KEY, PINATA_SECRET_API_KEY } from "../config/env.js";

/**
 * Service to handle metadata uploads to IPFS via Pinata.
 */
export class IpfsService {
  private readonly pinataUrl = "https://api.pinata.cloud/pinning/pinFileToIPFS";

  /**
   * Uploads organization metadata (name, description, and optional logo) to IPFS.
   * @returns The IPFS Content Identifier (CID)
   */
  async uploadOrgMetadata(
    name: string,
    description: string,
    logoBase64?: string
  ): Promise<string> {
    if (!PINATA_API_KEY || !PINATA_SECRET_API_KEY) {
      throw new Error(
        "IPFS provider credentials (PINATA_API_KEY and PINATA_SECRET_API_KEY) are not configured."
      );
    }

    const metadata = {
      name,
      description,
      logo: logoBase64,
      version: "1.0",
      updatedAt: new Date().toISOString(),
    };

    const data = new FormData();
    const buffer = Buffer.from(JSON.stringify(metadata));
    data.append("file", buffer, { filename: "metadata.json" });

    const response = await axios.post<{ IpfsHash: string }>(
      this.pinataUrl,
      data,
      {
        headers: {
          ...data.getHeaders(),
          pinata_api_key: PINATA_API_KEY,
          pinata_secret_api_key: PINATA_SECRET_API_KEY,
        },
      }
    );

    return response.data.IpfsHash;
  }
}

export const ipfsService = new IpfsService();
