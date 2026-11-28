/**
 * Example Enterprise API monetized with 2 lines of AgentRail x402 middleware
 */
import { agentrailX402 } from '../src/middleware';

// Mock Express-like minimal HTTP server for testing
import * as http from 'http';

const PORT = 3402;
const RECIPIENT = 'GBHRSZLBJNR32ERCZT6PE3HJVVQGXT5KWQXGL5SVEPJXUQUDXSDBCWVE';

const middleware = agentrailX402({
  priceStroops: 1000, // 0.0001 XLM (1 paisa micro-settlement)
  recipient: RECIPIENT,
  assetCode: 'XLM',
  allowFreePaths: ['/health']
});

const server = http.createServer((req, res) => {
  // Convert Node res to Express-like helper
  (res as any).status = function (code: number) {
    this.statusCode = code;
    return this;
  };
  (res as any).json = function (obj: any) {
    this.setHeader('Content-Type', 'application/json');
    this.end(JSON.stringify(obj, null, 2));
    return this;
  };

  middleware(req, res, () => {
    // Protected Enterprise Data Endpoint
    if (req.url === '/api/enterprise/market-intel') {
      (res as any).status(200).json({
        status: 'SUCCESS',
        data: {
          symbol: 'XLM/USDC',
          realTimeDepth: 'Orderbook bids: $0.5210, asks: $0.5215',
          institutionalSentiment: 'BULLISH_SOROBAN_PROTOCOL_30',
          queryTimestamp: new Date().toISOString()
        },
        receipt: (req as any).x402Receipt
      });
    } else {
      (res as any).status(404).json({ error: 'Not found' });
    }
  });
});

server.listen(PORT, () => {
  console.log(`[Enterprise API] Live on http://localhost:${PORT}`);
  console.log(`[Protected Route] http://localhost:${PORT}/api/enterprise/market-intel`);
  console.log(`[Pricing] 1000 Stroops (~$0.00003) per query via Stellar Soroban Protocol 30`);
});
