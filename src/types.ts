export interface X402Config {
  priceStroops: number; // e.g. 1000 = 0.0001 XLM (~$0.00003 or 1 paisa)
  recipient: string;    // Stellar G... address
  assetCode?: string;   // 'XLM' | 'USDC' (default: 'XLM')
  networkPassphrase?: string;
  horizonUrl?: string;
  allowFreePaths?: string[];
  maxClockSkewMs?: number;
  /** Maximum active unfulfilled challenge nonces retained in memory (default: 10000). */
  maxActiveNonces?: number;
  /** Maximum consumed proof entries retained in replay cache (default: 50000). */
  maxUsedProofs?: number;
}

export interface X402Challenge {
  error: string;
  status: 402;
  protocol: string;
  price_stroops: number;
  price_asset: string;
  recipient: string;
  network: string;
  timestamp: number;
  nonce: string;
  docs: string;
}

export interface X402PaymentReceipt {
  payer: string;
  recipient: string;
  amountStroops: number;
  asset: string;
  txHash: string;
  timestamp: number;
}
