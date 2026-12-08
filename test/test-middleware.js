const http = require('http');
const { Keypair } = require('@stellar/stellar-sdk');
const { agentrailX402, X402AgentClient } = require('../dist/index.js');

async function runTests() {
  console.log('--- Testing AgentRail x402 Cryptographic Middleware ---');

  const middleware = agentrailX402({
    priceStroops: 1000,
    recipient: 'GBHRSZLBJNR32ERCZT6PE3HJVVQGXT5KWQXGL5SVEPJXUQUDXSDBCWVE',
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

    console.log('\n🎉 ALL CRYPTOGRAPHIC AGENTRAIL X402 TESTS PASSED!\n');
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('Test Failed:', err);
  process.exit(1);
});

// ============================================================
// Next.js App Router withX402 Wrapper Tests (Issue #1)
// ============================================================
async function runWithX402Tests() {
  const assert = require('node:assert/strict');
  const { withX402 } = require('../dist/index.js');

  const config = {
    recipient: 'GDEMO5SCH2R5W5S63HVMQCXOFGCEXPSE2KL4GYRJY7GRTL4MYDB6M2CKY',
    priceStroops: 250000,
    assetCode: 'USDC',
  };

  let handlerCalled = false;
  const wrapped = withX402(async (req, ctx) => {
    handlerCalled = true;
    return new Response(JSON.stringify({ ok: true, id: ctx?.params?.id }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }, config);

  // 1. Missing x-402-payment-signature returns 402 with challenge JSON & WWW-Authenticate header
  const reqNoHeader = { headers: new Headers() };
  const res402 = await wrapped(reqNoHeader, { params: { id: '42' } });
  assert.equal(res402.status, 402);
  assert.equal(handlerCalled, false);
  const wwwAuth = res402.headers.get('www-authenticate');
  assert.ok(wwwAuth && wwwAuth.includes('protocol="stellar-soroban-x402-v1"'));
  assert.ok(wwwAuth.includes(`recipient="${config.recipient}"`));
  assert.ok(wwwAuth.includes(`amount="${config.priceStroops}"`));
  const body = await res402.json();
  assert.equal(body.status, 402);
  assert.equal(body.asset, 'USDC');
  assert.equal(body.price_stroops, 250000);
  assert.match(body.nonce, /^[a-f0-9]{24}$/);
  assert.ok(wwwAuth.includes(`nonce="${body.nonce}"`));

  // 2. Second unauthenticated request generates a fresh unique nonce
  const res402b = await wrapped({ headers: new Headers() });
  const bodyB = await res402b.json();
  assert.notEqual(bodyB.nonce, body.nonce);

  // 3. Present x-402-payment-signature passes through to inner handler with extra args
  const reqWithHeader = {
    headers: new Headers({ 'x-402-payment-signature': 'v1:mock-signed-proof' }),
  };
  const resOk = await wrapped(reqWithHeader, { params: { id: '42' } });
  assert.equal(handlerCalled, true);
  assert.equal(resOk.status, 200);
  const okBody = await resOk.json();
  assert.deepEqual(okBody, { ok: true, id: '42' });

  console.log('✅ All 3 withX402 Next.js App Router unit tests passed!');
}

runWithX402Tests().catch((err) => {
  console.error('❌ withX402 test failed:', err);
  process.exit(1);
});
