# AgentRail x402 ⚡
### 2-Line HTTP 402 Payment Required Express Middleware & Autonomous Micro-Streaming Gateway for Stellar Soroban

[![Stellar Mainnet Protocol 30](https://img.shields.io/badge/Stellar-Protocol%2030-blue)](https://stellar.org)
[![RFC 9110 HTTP 402](https://img.shields.io/badge/Standard-RFC%209110%20x402-emerald)](https://www.rfc-editor.org/rfc/rfc9110#name-402-payment-required)
[![NPM Version](https://img.shields.io/badge/npm-1.0.0-cb3837.svg)](https://www.npmjs.com/package/@sorobanagents/agentrail-x402)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

> **AgentRail x402 eliminates the enterprise subscription paywall blockade for AI agents.** Instead of forcing agents to pay $50/month with human credit cards, developers can monetize their APIs with 2 lines of Express middleware, enabling autonomous agents to stream sub-cent payments ($0.00003 / 1-paisa query) instantly on Stellar Soroban Protocol 30.

---

## 🌟 Live Interactive Showcase & 402 Simulator
Test the live HTTP 402 challenge & instant payment settlement:  
👉 **[https://sorobanagents.github.io/agentrail-x402/](https://sorobanagents.github.io/agentrail-x402/)**

---

## 🚀 Quickstart: Monetize ANY Express API in 2 Lines

```bash
npm install @sorobanagents/agentrail-x402
```

```typescript
import express from 'express';
import { agentrailX402 } from '@sorobanagents/agentrail-x402';

const app = express();

// Protect endpoints with 1000 stroops (0.0001 XLM / 1-paisa) micro-streaming
app.use('/api', agentrailX402({
  priceStroops: 1000,
  recipient: 'GBHRSZLBJNR32ERCZT6PE3HJVVQGXT5KWQXGL5SVEPJXUQUDXSDBCWVE'
}));

app.get('/api/intel', (req, res) => {
  res.json({
    data: "High-value enterprise market intelligence",
    receipt: req.x402Receipt // Cryptographic on-chain settlement proof
  });
});

app.listen(3000);
```

---

## 🤖 Client Usage: Autonomous AI Agent Drop-in

```typescript
import { x402Fetch, X402AgentClient } from '@sorobanagents/agentrail-x402';

// 1. One-line drop-in replacement for fetch:
const res = await x402Fetch('https://api.intel-hub.com/api/intel', {
  agentKeypair: myAgentKeypair
});
const data = await res.json();

// 2. Or using the dedicated client class:
const client = new X402AgentClient(AGENT_PUBLIC_KEY, AGENT_SECRET_KEY);
const response = await client.fetch('https://api.intel-hub.com/api/intel');
```

---

## 🧪 Run Tests & Mock Enterprise Server

```bash
# Run unit tests
npm test

# Run example enterprise server
npx tsx examples/enterprise-api-server.ts

# In another terminal, run autonomous agent buyer
npx tsx examples/autonomous-agent-buyer.ts
```

---

## 📜 License
MIT License. Created for the global autonomous AI agent economy on Stellar Soroban.
