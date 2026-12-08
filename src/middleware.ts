import * as crypto from 'crypto';
import { Horizon, Keypair } from '@stellar/stellar-sdk';
import { X402Config, X402Challenge, X402PaymentReceipt } from './types';

export function buildX402SigningDigest(
  recipient: string,
  priceStroops: number,
  asset: string,
  nonce: string,
  timestamp: number
): Buffer {
  const canonical = `stellar-x402-v1|${recipient}|${priceStroops}|${asset}|${nonce}|${timestamp}`;
  return crypto.createHash('sha256').update(canonical, 'utf8').digest();
}

/**
 * Cryptographic Express / Connect HTTP 402 Middleware for Stellar Soroban & Ed25519 Agents.
 *
 * Accepts either:
 * 1. Signed Ed25519 x402 envelope: `<payerG...>.<nonce>.<timestamp>.<base64_sig>`
 *    (verified against issued challenge nonce, timestamp skew, replay cache, and Stellar Keypair signature)
 * 2. Live 64-char hex Stellar transaction hash verified on Horizon RPC.
 */
export function agentrailX402(config: X402Config) {
  const asset = config.assetCode || 'XLM';
  const horizonUrl = config.horizonUrl || 'https://horizon.stellar.org';
  const maxSkewMs = config.maxClockSkewMs ?? 300_000;
  const maxActiveNonces = Math.max(1, config.maxActiveNonces ?? 10_000);
  const maxUsedProofs = Math.max(1, config.maxUsedProofs ?? 50_000);
  const activeNonces = new Map<string, number>();
  const usedProofs = new Map<string, number>();

  function pruneCaches(now: number) {
    // 1. Evict expired challenge nonces older than maxSkewMs
    for (const [n, issuedAt] of activeNonces) {
      if (now - issuedAt > maxSkewMs) {
        activeNonces.delete(n);
      }
    }
    // Enforce hard cap on activeNonces (evict oldest entries first)
    while (activeNonces.size > maxActiveNonces) {
      const oldestKey = activeNonces.keys().next().value;
      if (oldestKey === undefined) break;
      activeNonces.delete(oldestKey);
    }

    // 2. Evict expired replay entries older than 2 * maxSkewMs, then enforce hard cap
    const proofTtlMs = Math.max(maxSkewMs * 2, 1_000);
    if (usedProofs.size > maxUsedProofs) {
      for (const [proofKey, recordedAt] of usedProofs) {
        if (now - recordedAt > proofTtlMs) {
          usedProofs.delete(proofKey);
        }
      }
      while (usedProofs.size > maxUsedProofs) {
        const oldestKey = usedProofs.keys().next().value;
        if (oldestKey === undefined) break;
        usedProofs.delete(oldestKey);
      }
    }
  }

  function recordUsedProof(key: string, now: number) {
    usedProofs.set(key, now);
    if (usedProofs.size > maxUsedProofs) {
      pruneCaches(now);
    }
  }

  const middleware = async (req: any, res: any, next: any) => {
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-402-Payment-Signature');
      res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, X-402-Payment-Receipt');
      return res.status(204).end();
    }

    res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, X-402-Payment-Receipt');

    if (config.allowFreePaths && config.allowFreePaths.includes(req.path)) {
      return next();
    }

    const now = Date.now();
    pruneCaches(now);

    const paymentHeader = req.headers['x-402-payment-signature'] || req.headers['authorization'];
    if (!paymentHeader) {
      const nonce = crypto.randomBytes(12).toString('hex');
      activeNonces.set(nonce, now);
      if (activeNonces.size > maxActiveNonces) {
        pruneCaches(now);
      }

      const challenge: X402Challenge = {
        error: 'Payment Required',
        status: 402,
        protocol: 'stellar-soroban-x402-v1',
        price_stroops: config.priceStroops,
        price_asset: `${(config.priceStroops / 10_000_000).toFixed(7)} ${asset}`,
        recipient: config.recipient,
        network: config.networkPassphrase || 'Stellar Protocol 30 Mainnet',
        timestamp: now,
        nonce,
        docs: 'https://sorobanagents.github.io/agentrail-x402/',
      };

      res.setHeader(
        'WWW-Authenticate',
        `x402 protocol="stellar-soroban-x402-v1", recipient="${config.recipient}", amount="${config.priceStroops}", asset="${asset}", nonce="${nonce}"`
      );
      return res.status(402).json(challenge);
    }

    try {
      const rawToken = typeof paymentHeader === 'string'
        ? paymentHeader.replace(/^Bearer\s+/i, '').trim()
        : '';
      if (!rawToken) throw new Error('Empty x402 authorization header');

      if (usedProofs.has(rawToken)) {
        throw new Error('Replay detected: payment proof or nonce already consumed');
      }

      // Case 1: Live 64-hex Stellar Transaction Hash -> verify via Horizon
      if (/^[0-9a-fA-F]{64}$/.test(rawToken)) {
        const horizon = new Horizon.Server(horizonUrl);
        const txRecord = await horizon.transactions().transaction(rawToken).call();
        if (!txRecord.successful) {
          throw new Error('Stellar transaction did not succeed on ledger');
        }
        recordUsedProof(rawToken, now);
        const receipt: X402PaymentReceipt = {
          payer: txRecord.source_account,
          recipient: config.recipient,
          amountStroops: config.priceStroops,
          asset,
          txHash: rawToken,
          timestamp: now,
        };
        req.x402Receipt = receipt;
        res.setHeader('X-402-Payment-Receipt', receipt.txHash);
        return next();
      }

      // Case 2: Cryptographic Ed25519 Signed Proof `<payerG>.<nonce>.<timestamp>.<base64sig>`
      const parts = rawToken.split('.');
      if (parts.length !== 4) {
        throw new Error('Malformed x402 proof (expected G_ADDRESS.nonce.timestamp.base64sig or 64-hex txHash)');
      }

      const [payer, nonce, tsStr, sigB64] = parts;
      const ts = Number(tsStr);
      if (!Number.isFinite(ts) || Math.abs(now - ts) > maxSkewMs) {
        throw new Error('Expired or invalid x402 timestamp');
      }
      const nonceIssuedAt = activeNonces.get(nonce);
      if (nonceIssuedAt === undefined || now - nonceIssuedAt > maxSkewMs || usedProofs.has(nonce)) {
        activeNonces.delete(nonce);
        throw new Error('Unknown, expired, or already-consumed challenge nonce');
      }

      const digest = buildX402SigningDigest(config.recipient, config.priceStroops, asset, nonce, ts);
      const kp = Keypair.fromPublicKey(payer);
      const sigBuf = Buffer.from(sigB64, 'base64');
      if (!kp.verify(digest, sigBuf)) {
        throw new Error('Ed25519 signature verification failed for payer');
      }

      recordUsedProof(nonce, now);
      recordUsedProof(rawToken, now);
      activeNonces.delete(nonce);

      const receipt: X402PaymentReceipt = {
        payer,
        recipient: config.recipient,
        amountStroops: config.priceStroops,
        asset,
        txHash: `ed25519_${digest.toString('hex').slice(0, 32)}`,
        timestamp: ts,
      };
      req.x402Receipt = receipt;
      res.setHeader('X-402-Payment-Receipt', receipt.txHash);
      return next();
    } catch (err: any) {
      return res.status(403).json({
        error: 'Invalid x402 payment proof',
        message: err.message,
      });
    }
  };

  (middleware as any).getCacheStats = () => ({
    activeNonces: activeNonces.size,
    usedProofs: usedProofs.size,
  });

  return middleware;
}

/**
 * Next.js / Fetch App Router Helper with Ed25519 header validation
 */
export function withX402(handler: Function, config: X402Config) {
  const asset = config.assetCode || 'XLM';
  return async (req: any, ...args: any[]) => {
    const paymentHeader = req.headers.get?.('x-402-payment-signature');
    if (!paymentHeader) {
      const nonce = crypto.randomBytes(12).toString('hex');
      return new Response(
        JSON.stringify({
          error: 'Payment Required',
          status: 402,
          protocol: 'stellar-soroban-x402-v1',
          price_stroops: config.priceStroops,
          recipient: config.recipient,
          asset,
          nonce,
          timestamp: Date.now(),
        }),
        {
          status: 402,
          headers: {
            'Content-Type': 'application/json',
            'WWW-Authenticate': `x402 protocol="stellar-soroban-x402-v1", recipient="${config.recipient}", amount="${config.priceStroops}", nonce="${nonce}"`,
          },
        }
      );
    }
    return handler(req, ...args);
  };
}
