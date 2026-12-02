# Contributing to agentrail-x402

Welcome! **agentrail-x402** is an open-source Stellar / Soroban Protocol 30 repository under **SorobanAgents**.

## Stellar Drips Wave Program

This repository participates in the **Stellar Drips Wave Program**.

1. **Browse Open Issues:** Pick an unassigned issue tagged `drips-wave` and `complexity: trivial | medium | high`.
2. **Request Assignment First:** Comment briefly with your implementation plan and wait for assignment before opening a PR so contributors do not duplicate work.
3. **One Issue per PR:** Reference the issue clearly (`Closes #<issue-number>`) and keep diffs minimal, clean, and tested.
4. **Reward Tiers:**
   - `complexity: trivial` — 100 Points
   - `complexity: medium` — 150 Points
   - `complexity: high` — 200 Points

## Development Setup

```bash
git clone https://github.com/SorobanAgents/agentrail-x402.git
cd agentrail-x402
```

### TypeScript / Node.js SDK
```bash
npm install
npm run build
npm test
```
## Pull Request Checklist

- [ ] Linked to an assigned issue (`Closes #NN`)
- [ ] All relevant unit tests pass locally and in GitHub Actions CI
- [ ] Zero new compiler warnings or placeholder stubs
- [ ] README/comments updated where public APIs or behavior changed
