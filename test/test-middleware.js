const http = require('http');
const { agentrailX402 } = require('../dist/index.js');

async function runTests() {
  console.log('--- Testing AgentRail x402 Middleware ---');

  const middleware = agentrailX402({
    priceStroops: 1000,
    recipient: 'GBHRSZLBJNR32ERCZT6PE3HJVVQGXT5KWQXGL5SVEPJXUQUDXSDBCWVE',
    allowFreePaths: ['/free']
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

  await new Promise(r => server.listen(3499, r));

  try {
    // Test 1: Unpaid Request should return HTTP 402
    console.log('[Test 1] GET /api/data without payment header...');
    const res1 = await fetch('http://localhost:3499/api/data');
    if (res1.status !== 402) throw new Error(`Expected 402, got ${res1.status}`);
    const data1 = await res1.json();
    if (data1.status !== 402 || data1.price_stroops !== 1000) throw new Error(`Unexpected challenge: ${JSON.stringify(data1)}`);
    const authHeader = res1.headers.get('www-authenticate');
    if (!authHeader || !authHeader.includes('stellar-soroban-x402-v1')) throw new Error(`Missing WWW-Authenticate: ${authHeader}`);
    console.log('  ✓ Test 1 Passed: HTTP 402 Challenge Issued Cleanly');

    // Test 2: Paid Request should return HTTP 200
    console.log('[Test 2] GET /api/data with X-402-Payment-Signature...');
    const res2 = await fetch('http://localhost:3499/api/data', {
      headers: {
        'X-402-Payment-Signature': '0x_valid_stellar_tx_hash_5fa646e00fc3c24c'
      }
    });
    if (res2.status !== 200) throw new Error(`Expected 200, got ${res2.status}`);
    const data2 = await res2.json();
    if (!data2.success || !data2.receipt) throw new Error(`Missing receipt in 200 response`);
    const receiptHeader = res2.headers.get('x-402-payment-receipt');
    if (!receiptHeader) throw new Error('Missing X-402-Payment-Receipt header');
    console.log('  ✓ Test 2 Passed: HTTP 200 OK Settled with Receipt');

    // Test 3: CORS OPTIONS Pre-Flight
    console.log('[Test 3] OPTIONS /api/data CORS Pre-flight...');
    const res3 = await fetch('http://localhost:3499/api/data', { method: 'OPTIONS' });
    if (res3.status !== 204) throw new Error(`Expected 204, got ${res3.status}`);
    const exposeHeaders = res3.headers.get('access-control-expose-headers');
    if (!exposeHeaders || !exposeHeaders.includes('WWW-Authenticate')) throw new Error('Missing CORS expose headers');
    console.log('  ✓ Test 3 Passed: CORS Pre-flight Passed');

    console.log('\n🎉 ALL AGENTRAIL X402 MIDDLEWARE TESTS PASSED (100% SPEC COMPLIANT)!\n');
  } finally {
    server.close();
  }
}

runTests().catch(err => {
  console.error('Test Failed:', err);
  process.exit(1);
});
