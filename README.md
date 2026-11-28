# AgentRail x402 ⚡
### 2-Line HTTP 402 Payment Required Express Middleware & Autonomous Micro-Streaming Gateway for Stellar Soroban

[![Stellar Mainnet Protocol 30](https://img.shields.io/badge/Stellar-Protocol%2030-blue)](https://stellar.org)
[![RFC 9110 HTTP 402](https://img.shields.io/badge/Standard-RFC%209110%20x402-emerald)](https://www.rfc-editor.org/rfc/rfc9110#name-402-payment-required)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

> **AgentRail x402 eliminates the enterprise subscription paywall blockade for AI agents.** Instead of forcing agents to pay $50/month with human credit cards, developers can monetize their APIs with 2 lines of Express middleware, enabling autonomous agents to stream sub-cent payments ($0.00003 / query) instantly on Stellar Soroban Protocol 30.

---

## 🌟 Live Interactive Showcase & 402 Simulator
Test the live HTTP 402 challenge & instant payment settlement:  
👉 **[https://sorobanagents.github.io/agentrail-x402/](https://sorobanagents.github.io/agentrail-x402/)**

---

## 🚀 Quickstart in 2 Lines of Code

```bash
npm install @sorobanagents/agentrail-x402
```

```typescript
import express from 'express';
import { agentrailX402 } from '@sorobanagents/agentrail-x402';

const app = express();

// Protect endpoints with 1000 stroops (0.0001 XLM) micro-streaming
app.use('/api', agentrailX402({
  priceStroops: 1000,
  recipient: 'GAX402_RECIPIENT_STELLAR_ADDRESS_99999999999999'
}));

app.get('/api/intel', (req, res) => {
  res.json({ data: "High-value enterprise market intelligence" });
});

app.listen(3000);
```

---

## 🤖 Client Usage (For Autonomous AI Agents)

```typescript
import { X402AgentClient } from '@sorobanagents/agentrail-x402';

const client = new X402AgentClient(AGENT_PUBLIC_KEY, AGENT_SECRET_KEY);

// Automatically intercepts HTTP 402, signs payment on Soroban, and fulfills query
const response = await client.fetchWith402('https://api.intel-hub.com/api/intel');
const data = await response.json();
```

---

## 📜 License
MIT License. Created for the global autonomous AI agent economy on Stellar Soroban.
