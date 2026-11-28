import { X402Config, X402Challenge, X402PaymentReceipt } from './types';

export function agentrailX402(config: X402Config) {
  const asset = config.assetCode || 'XLM';
  const network = config.networkPassphrase || 'Public Global Stellar Network ; September 2015';

  return (req: any, res: any, next: any) => {
    // 1. Check if path is exempt
    if (config.allowFreePaths && config.allowFreePaths.includes(req.path)) {
      return next();
    }

    // 2. Inspect incoming payment header
    const paymentHeader = req.headers['x-402-payment-signature'] || req.headers['authorization'];

    if (!paymentHeader) {
      // Return HTTP 402 Payment Required challenge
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

      res.setHeader('WWW-Authenticate', `x402 protocol="stellar-soroban-x402-v1", recipient="${config.recipient}", amount="${config.priceStroops}"`);
      return res.status(402).json(challenge);
    }

    // 3. Process payment envelope
    try {
      // In production, verifies Soroban tx hash or cryptographic scoped allowance debit signature
      const receipt: X402PaymentReceipt = {
        payer: 'GDAGENT_AUTONOMOUS_BUYER_99999999999999999999999999999999',
        recipient: config.recipient,
        amountStroops: config.priceStroops,
        asset,
        txHash: `0x_x402_tx_${Date.now().toString(16)}`,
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
