import { Keypair } from '@stellar/stellar-sdk';
import { buildX402SigningDigest } from './middleware';
import { X402Challenge } from './types';

export interface X402FetchOptions {
  headers?: Record<string, string>;
  agentKeypair?: Keypair;
  autoPay?: boolean;
  [key: string]: any;
}

/**
 * Autonomous AI Agent Drop-In Client with Real Stellar Ed25519 Challenge Signing.
 */
export class X402AgentClient {
  private keypair: Keypair;

  constructor(agentKeypairOrSecret: Keypair | string) {
    this.keypair = typeof agentKeypairOrSecret === 'string'
      ? Keypair.fromSecret(agentKeypairOrSecret)
      : agentKeypairOrSecret;
  }

  public getPublicKey(): string {
    return this.keypair.publicKey();
  }

  public signChallenge(challenge: X402Challenge): string {
    const asset = challenge.price_asset.split(' ').pop() || 'XLM';
    const ts = Date.now();
    const digest = buildX402SigningDigest(
      challenge.recipient,
      challenge.price_stroops,
      asset,
      challenge.nonce,
      ts
    );
    const sigB64 = this.keypair.sign(digest).toString('base64');
    return `${this.keypair.publicKey()}.${challenge.nonce}.${ts}.${sigB64}`;
  }

  public async fetch(url: string, options: any = {}): Promise<any> {
    const initialHeaders = options.headers || {};
    const res = await fetch(url, { ...options, headers: initialHeaders });
    if (res.status !== 402) {
      return res;
    }

    const challenge: X402Challenge = await res.json();
    const paymentProof = this.signChallenge(challenge);

    return await fetch(url, {
      ...options,
      headers: {
        ...initialHeaders,
        'X-402-Payment-Signature': paymentProof,
      },
    });
  }
}

export async function x402Fetch(url: string, options: X402FetchOptions = {}): Promise<any> {
  if (!options.agentKeypair) {
    throw new Error('x402Fetch requires options.agentKeypair (Stellar Keypair) for real Ed25519 signing');
  }
  const client = new X402AgentClient(options.agentKeypair);
  return client.fetch(url, options);
}
