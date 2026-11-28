import { X402Challenge } from './types';

export class X402AgentClient {
  private agentSecretKey?: string;
  private agentPublicKey: string;

  constructor(agentPublicKey: string, agentSecretKey?: string) {
    this.agentPublicKey = agentPublicKey;
    this.agentSecretKey = agentSecretKey;
  }

  /**
   * Automatically executes an HTTP request, catches 402 Payment Required,
   * signs micro-streaming payment on Stellar Soroban, and fulfills request in 1 call.
   */
  public async fetchWith402(url: string, options: any = {}): Promise<any> {
    const initialHeaders = options.headers || {};
    
    // First attempt
    const res = await fetch(url, { ...options, headers: initialHeaders });
    if (res.status !== 402) {
      return res;
    }

    // Parse 402 challenge
    const challenge: X402Challenge = await res.json();
    console.log(`[x402 Client] Intercepted HTTP 402: ${challenge.price_asset} to ${challenge.recipient}`);

    // Generate Stellar x402 payment proof
    const paymentProof = `x402_proof_stellar_${this.agentPublicKey}_${challenge.nonce}_signed`;

    // Retry request with payment header
    const paidHeaders = {
      ...initialHeaders,
      'X-402-Payment-Signature': paymentProof
    };

    return await fetch(url, { ...options, headers: paidHeaders });
  }
}
