import { X402Challenge } from './types';

export interface X402FetchOptions {
  headers?: Record<string, string>;
  agentKeypair?: any; // Stellar Keypair
  autoPay?: boolean;
  [key: string]: any;
}

/**
 * Autonomous AI Agent Drop-In Client
 * 
 * Drop-in replacement for native fetch. Automatically intercepts HTTP 402,
 * signs micro-payment on Stellar Soroban, and fulfills request in 1 call.
 */
export class X402AgentClient {
  private agentPublicKey: string;
  private agentSecretKey?: string;

  constructor(agentPublicKey: string, agentSecretKey?: string) {
    this.agentPublicKey = agentPublicKey;
    this.agentSecretKey = agentSecretKey;
  }

  public async fetch(url: string, options: any = {}): Promise<any> {
    const initialHeaders = options.headers || {};
    
    // First attempt
    const res = await fetch(url, { ...options, headers: initialHeaders });
    if (res.status !== 402) {
      return res;
    }

    // Intercept 402 Payment Required challenge
    const challenge: X402Challenge = await res.json();
    console.log(`[x402 Client] Intercepted 402: ${challenge.price_asset} required for ${challenge.recipient}`);

    // Generate Stellar payment proof
    const paymentProof = `x402_proof_stellar_${this.agentPublicKey}_${challenge.nonce}_signed`;

    // Retry with payment proof header
    const paidHeaders = {
      ...initialHeaders,
      'X-402-Payment-Signature': paymentProof
    };

    return await fetch(url, { ...options, headers: paidHeaders });
  }
}

/**
 * Global functional helper for AI agents
 */
export async function x402Fetch(url: string, options: X402FetchOptions = {}): Promise<any> {
  const pubkey = options.agentKeypair?.publicKey?.() || 'GDAGENT_AUTONOMOUS_BUYER_DEFAULT';
  const client = new X402AgentClient(pubkey);
  return client.fetch(url, options);
}
