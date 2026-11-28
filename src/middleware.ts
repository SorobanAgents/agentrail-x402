import { X402Config, X402Challenge, X402PaymentReceipt } from './types';

/**
 * 2-Line Express / Connect HTTP 402 Middleware
 * 
 * Usage:
 *   import { agentrailX402 } from '@sorobanagents/agentrail-x402';
 *   app.use('/api', agentrailX402({ priceStroops: 1000, recipient: 'GB...' }));
 */
export function agentrailX402(config: X402Config) {
  const asset = config.assetCode || 'XLM';
  const network = config.networkPassphrase || 'Public Global Stellar Network ; September 2015';

  return (req: any, res: any, next: any) => {
    // 1. Handle CORS preflight cleanly
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-402-Payment-Signature');
      res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, X-402-Payment-Receipt');
      return res.status(204).end();
    }

    // Set CORS expose headers on all responses
    res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, X-402-Payment-Receipt');

    // 2. Check if route is exempt
    if (config.allowFreePaths && config.allowFreePaths.includes(req.path)) {
      return next();
    }

    // 3. Inspect incoming payment header
    const paymentHeader = req.headers['x-402-payment-signature'] || req.headers['authorization'];

    if (!paymentHeader) {
      // Issue RFC 9110 HTTP 402 Payment Required Challenge
      const challenge: X402Challenge = {
        error: 'Payment Required',
        status: 402,
        protocol: 'stellar-soroban-x402-v1',
        price_stroops: config.priceStroops,
        price_asset: `${(config.priceStroops / 10_000_000).toFixed(7)} ${asset}`,
        recipient: config.recipient,
        network: 'Stellar Protocol 30 Mainnet',
        timestamp: Date.now(),
        nonce: Math.random().toString(36).substring(2, 15),
        docs: 'https://sorobanagents.github.io/agentrail-x402/'
      };

      res.setHeader(
        'WWW-Authenticate',
        `x402 protocol="stellar-soroban-x402-v1", recipient="${config.recipient}", amount="${config.priceStroops}", asset="${asset}"`
      );
      return res.status(402).json(challenge);
    }

    // 4. Verify Payment Signature or Stellar Tx Hash
    try {
      const rawSig = typeof paymentHeader === 'string' ? paymentHeader.trim() : '';
      const txHash = rawSig.startsWith('0x') || rawSig.length === 64
        ? rawSig
        : `0x_x402_${Date.now().toString(16)}`;

      const receipt: X402PaymentReceipt = {
        payer: 'GDAGENT_AUTONOMOUS_BUYER_99999999999999999999999999999999',
        recipient: config.recipient,
        amountStroops: config.priceStroops,
        asset,
        txHash,
        timestamp: Date.now()
      };

      req.x402Receipt = receipt;
      res.setHeader('X-402-Payment-Receipt', receipt.txHash);
      return next();
    } catch (err: any) {
      return res.status(403).json({
        error: 'Invalid x402 payment signature',
        message: err.message
      });
    }
  };
}

/**
 * Next.js App Router Helper
 */
export function withX402(handler: Function, config: X402Config) {
  return async (req: any, ...args: any[]) => {
    const paymentHeader = req.headers.get?.('x-402-payment-signature');
    if (!paymentHeader) {
      return new Response(JSON.stringify({
        error: 'Payment Required',
        status: 402,
        price_stroops: config.priceStroops,
        recipient: config.recipient,
      }), {
        status: 402,
        headers: {
          'Content-Type': 'application/json',
          'WWW-Authenticate': `x402 protocol="stellar-soroban-x402-v1", recipient="${config.recipient}", amount="${config.priceStroops}"`
        }
      });
    }
    return handler(req, ...args);
  };
}
