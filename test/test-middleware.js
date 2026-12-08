const http = require('http');
const { Keypair } = require('@stellar/stellar-sdk');
const { agentrailX402, X402AgentClient } = require('../dist/index.js');

function createMockHorizon(txMap, opsMap) {
  return {
    transactions() {
      return {
        transaction(hash) {
          return {
            async call() {
              if (!txMap[hash]) throw new Error('Transaction not found');
              return txMap[hash];
            },
          };
        },
      };
    },
    operations() {
      return {
        forTransaction(hash) {
          return {
            async call() {
              return { records: opsMap[hash] || [] };
            },
          };
        },
      };
    },
  };
}

async function runTests() {
  console.log('--- Testing AgentRail x402 Cryptographic Middleware ---');

  const recipient = 'GBHRSZLBJNR32ERCZT6PE3HJVVQGXT5KWQXGL5SVEPJXUQUDXSDBCWVE';
  const otherRecipient = 'GD5DJQDDBKGAYNEAXU562HYGOOSYAEOO6AS53PZXBOZGCP5M2OPGMZV3';
  const buyerKeypair = Keypair.random();

  const validHash = 'a'.repeat(64);
  const wrongRecipientHash = 'b'.repeat(64);
  const lowAmountHash = 'c'.repeat(64);
  const wrongAssetHash = 'd'.repeat(64);
  const failedTxHash = 'e'.repeat(64);

  const mockHorizon = createMockHorizon(
    {
      [validHash]: { successful: true, source_account: buyerKeypair.publicKey() },
      [wrongRecipientHash]: { successful: true, source_account: buyerKeypair.publicKey() },
      [lowAmountHash]: { successful: true, source_account: buyerKeypair.publicKey() },
      [wrongAssetHash]: { successful: true, source_account: buyerKeypair.publicKey() },
      [failedTxHash]: { successful: false, source_account: buyerKeypair.publicKey() },
    },
    {
      [validHash]: [
        {
          type: 'payment',
          from: buyerKeypair.publicKey(),
          to: recipient,
          asset_type: 'native',
          amount: '0.0001000', // exact 1000 stroops
        },
      ],
      [wrongRecipientHash]: [
        {
          type: 'payment',
          from: buyerKeypair.publicKey(),
          to: otherRecipient,
          asset_type: 'native',
          amount: '0.0005000',
        },
      ],
      [lowAmountHash]: [
        {
          type: 'payment',
          from: buyerKeypair.publicKey(),
          to: recipient,
          asset_type: 'native',
          amount: '0.0000999', // 999 stroops < 1000
        },
      ],
      [wrongAssetHash]: [
        {
          type: 'payment',
          from: buyerKeypair.publicKey(),
          to: recipient,
          asset_type: 'credit_alphanum4',
          asset_code: 'USDC',
          amount: '1.0000000',
        },
      ],
      [failedTxHash]: [],
    }
  );

  const middleware = agentrailX402({
    priceStroops: 1000,
    recipient,
    allowFreePaths: ['/free'],
    horizonClient: mockHorizon,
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

  try {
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

    // Test 5: 64-hex txHash with matching Horizon payment operation succeeds (HTTP 200)
    const res5 = await fetch('http://localhost:3499/api/data', {
      headers: { 'X-402-Payment-Signature': validHash },
    });
    if (res5.status !== 200) throw new Error(`Expected 200 for valid Horizon payment, got ${res5.status}`);
    const body5 = await res5.json();
    if (body5.receipt.amountStroops !== 1000 || body5.receipt.recipient !== recipient) {
      throw new Error(`Unexpected receipt: ${JSON.stringify(body5.receipt)}`);
    }
    console.log('  ✓ Test 5 Passed: 64-hex Horizon Payment Op Verified (Recipient + Exact Stroops)');

    // Test 6: Replaying consumed 64-hex txHash rejected (HTTP 403)
    const res6 = await fetch('http://localhost:3499/api/data', {
      headers: { 'X-402-Payment-Signature': validHash },
    });
    if (res6.status !== 403) throw new Error(`Expected 403 on replayed txHash, got ${res6.status}`);
    console.log('  ✓ Test 6 Passed: Replayed 64-hex txHash Rejected with HTTP 403');

    // Test 7: Mismatched recipient rejected (HTTP 403)
    const res7 = await fetch('http://localhost:3499/api/data', {
      headers: { 'X-402-Payment-Signature': wrongRecipientHash },
    });
    if (res7.status !== 403) throw new Error(`Expected 403 for mismatched recipient, got ${res7.status}`);
    console.log('  ✓ Test 7 Passed: Mismatched Horizon Recipient Rejected with HTTP 403');

    // Test 8: Insufficient payment amount (999 < 1000 stroops) rejected (HTTP 403)
    const res8 = await fetch('http://localhost:3499/api/data', {
      headers: { 'X-402-Payment-Signature': lowAmountHash },
    });
    if (res8.status !== 403) throw new Error(`Expected 403 for insufficient stroops, got ${res8.status}`);
    console.log('  ✓ Test 8 Passed: Insufficient Horizon Payment Amount Rejected with HTTP 403');

    // Test 9: Mismatched asset rejected (HTTP 403)
    const res9 = await fetch('http://localhost:3499/api/data', {
      headers: { 'X-402-Payment-Signature': wrongAssetHash },
    });
    if (res9.status !== 403) throw new Error(`Expected 403 for mismatched asset, got ${res9.status}`);
    console.log('  ✓ Test 9 Passed: Mismatched Horizon Payment Asset Rejected with HTTP 403');

    // Test 10: Unsuccessful Horizon tx rejected (HTTP 403)
    const res10 = await fetch('http://localhost:3499/api/data', {
      headers: { 'X-402-Payment-Signature': failedTxHash },
    });
    if (res10.status !== 403) throw new Error(`Expected 403 for failed Horizon tx, got ${res10.status}`);
    console.log('  ✓ Test 10 Passed: Unsuccessful Horizon Transaction Rejected with HTTP 403');

    console.log('\n🎉 ALL 10 CRYPTOGRAPHIC AGENTRAIL X402 TESTS PASSED!\n');
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('Test Failed:', err);
  process.exit(1);
});
