const http = require('http');
const { Keypair } = require('@stellar/stellar-sdk');
const { agentrailX402, X402AgentClient, buildX402SigningDigest } = require('../dist/index.js');

async function runTests() {
  console.log('--- Testing AgentRail x402 Cryptographic Middleware ---');

  const recipient = 'GBHRSZLBJNR32ERCZT6PE3HJVVQGXT5KWQXGL5SVEPJXUQUDXSDBCWVE';
  const middleware = agentrailX402({
    priceStroops: 1000,
    recipient,
    allowFreePaths: ['/free'],
  });

  const server = http.createServer((req, res) => {
    res.status = function (c) { this.statusCode = c; return this; };
    res.json = function (obj) {
      this.setHeader('Content-Type', 'application/json');
      this.end(JSON.stringify(obj));
      return this;
    };
    middleware(req, res, () => {
      res.status(200).json({ success: true, receipt: req.x402Receipt });
    });
  });

  await new Promise((r) => server.listen(3499, r));

  // Secondary short-TTL / bounded-cache middleware for TTL pruning tests
  const boundedMiddleware = agentrailX402({
    priceStroops: 1000,
    recipient,
    maxClockSkewMs: 60,
    maxActiveNonces: 5,
    maxUsedProofs: 10,
  });
  const boundedServer = http.createServer((req, res) => {
    res.status = function (c) { this.statusCode = c; return this; };
    res.json = function (obj) {
      this.setHeader('Content-Type', 'application/json');
      this.end(JSON.stringify(obj));
      return this;
    };
    boundedMiddleware(req, res, () => {
      res.status(200).json({ success: true, receipt: req.x402Receipt });
    });
  });
  await new Promise((r) => boundedServer.listen(3500, r));

  try {
    const buyerKeypair = Keypair.random();
    const agentClient = new X402AgentClient(buyerKeypair);

    // Test 1: Unpaid Request returns HTTP 402 with real random nonce
    const res1 = await fetch('http://localhost:3499/api/data');
    if (res1.status !== 402) throw new Error(`Expected 402, got ${res1.status}`);
    const challenge = await res1.json();
    if (!challenge.nonce || challenge.price_stroops !== 1000) throw new Error('Invalid challenge');
    console.log('  ✓ Test 1 Passed: HTTP 402 Challenge Issued with Cryptographic Nonce');

    // Test 2: Real X402AgentClient Ed25519 auto-pay settles with verified payer public key
    const res2 = await agentClient.fetch('http://localhost:3499/api/data');
    if (res2.status !== 200) throw new Error(`Expected 200, got ${res2.status}`);
    const body2 = await res2.json();
    if (body2.receipt.payer !== buyerKeypair.publicKey()) {
      throw new Error(`Expected verified payer ${buyerKeypair.publicKey()}, got ${body2.receipt.payer}`);
    }
    console.log('  ✓ Test 2 Passed: Real Ed25519 Signed x402 Payment Settled & Verified');

    // Test 3: Forged / Replay Payment Signature MUST be rejected with HTTP 403
    const res3 = await fetch('http://localhost:3499/api/data', {
      headers: {
        'X-402-Payment-Signature': `${buyerKeypair.publicKey()}.${challenge.nonce}.${Date.now()}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==`,
      },
    });
    if (res3.status !== 403) throw new Error(`Expected 403 on forged/replayed sig, got ${res3.status}`);
    console.log('  ✓ Test 3 Passed: Forged / Replayed Proof Rejected with HTTP 403');

    // Test 4: CORS OPTIONS Pre-Flight
    const res4 = await fetch('http://localhost:3499/api/data', { method: 'OPTIONS' });
    if (res4.status !== 204) throw new Error(`Expected 204, got ${res4.status}`);
    console.log('  ✓ Test 4 Passed: CORS Pre-flight Passed');

    // Test 5: Bounded activeNonces cap prevents unbounded memory growth under repeated 402 traffic
    for (let i = 0; i < 20; i++) {
      const r = await fetch('http://localhost:3500/api/data');
      if (r.status !== 402) throw new Error(`Expected 402 on flood req ${i}`);
    }
    const statsAfterFlood = boundedMiddleware.getCacheStats();
    if (statsAfterFlood.activeNonces > 5) {
      throw new Error(`Expected activeNonces <= 5, got ${statsAfterFlood.activeNonces}`);
    }
    console.log(`  ✓ Test 5 Passed: activeNonces Bounded at ${statsAfterFlood.activeNonces} After 20 Unfulfilled 402s`);

    // Test 6: Stale challenge nonce older than maxClockSkewMs is pruned and rejected with HTTP 403
    const staleChallengeRes = await fetch('http://localhost:3500/api/data');
    const staleChallenge = await staleChallengeRes.json();
    await new Promise((r) => setTimeout(r, 90));

    const freshTs = Date.now();
    const digest = buildX402SigningDigest(recipient, 1000, 'XLM', staleChallenge.nonce, freshTs);
    const sig = buyerKeypair.sign(digest).toString('base64');
    const staleVerifyRes = await fetch('http://localhost:3500/api/data', {
      headers: {
        'X-402-Payment-Signature': `${buyerKeypair.publicKey()}.${staleChallenge.nonce}.${freshTs}.${sig}`,
      },
    });
    if (staleVerifyRes.status !== 403) {
      throw new Error(`Expected 403 for expired challenge nonce, got ${staleVerifyRes.status}`);
    }
    const statsAfterExpiry = boundedMiddleware.getCacheStats();
    if (statsAfterExpiry.activeNonces !== 0) {
      throw new Error(`Expected expired nonces to be pruned to 0, got ${statsAfterExpiry.activeNonces}`);
    }
    console.log('  ✓ Test 6 Passed: Expired Challenge Nonces Pruned & Rejected Cleanly with HTTP 403');

    console.log('\n🎉 ALL 6 CRYPTOGRAPHIC AGENTRAIL X402 TESTS PASSED!\n');
  } finally {
    server.close();
    boundedServer.close();
  }
}

runTests().catch((err) => {
  console.error('Test Failed:', err);
  process.exit(1);
});
