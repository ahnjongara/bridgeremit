# Stellar Hacks: Full Orbit — Submission Text (ready to paste)

## Title
BridgeRemit Agent API — guarded cross-border remittances for AI agents on Stellar

## Description
Indonesia has millions of migrant workers sending money home every month.
Traditional remittance services take around 5-7% in fees and FX margin and
1-3 business days to settle. The expensive part is the settlement layer
between institutions — exactly what Stellar replaces.

BridgeRemit started as a comparison demo (traditional vs Stellar cost across
58 send / 57 destination currencies) with a live testnet payment. For
Stellar Hacks: Full Orbit we built the new piece: an **Agent Remittance API**
that lets an AI agent remit cross-border over Stellar in three calls —
quote, remit, verify — with hard spending guardrails so an autonomous agent
cannot overspend:

- `GET /quote?from=MYR&to=IDR&amount=500` — cheapest-route quote: traditional
  cost vs Stellar cost, what the recipient actually gets, and speed.
- `POST /remit` — executes a real Stellar testnet payment with a structured
  memo binding the payment to its quote, and returns a verifiable receipt
  (tx hash, ledger, fee charged, explorer link, full cost breakdown).
- `GET /receipt/:hash` — anyone re-verifies the receipt directly on Horizon.

Agent safety is built in, not bolted on: per-transaction and daily spending
caps checked before signing, idempotency keys so an agent retry never pays
twice, and destination validation. In the live demo, sending 500 MYR home
delivers 1,924,999.95 IDR via Stellar versus 1,799,875 IDR through a
traditional service (indicative demo rates), settled in ~5 seconds for a
100-stroop network fee.

## Links
- Repo: https://github.com/ahnjongara/bridgeremit
- Live demo (comparison page): https://ahnjongara.github.io/bridgeremit/
- Proof tx (new Agent API work): https://stellar.expert/explorer/testnet/tx/aaec8bfe341271a23340fb73634de45a4c461121cead3b17e90dfde647fcf1af
- Tx hash: aaec8bfe341271a23340fb73634de45a4c461121cead3b17e90dfde647fcf1af (ledger 6262957, memo BR1|MYRIDR|500|4d610d)

## How to run
```bash
npm install
node agent-api.mjs demo    # quote -> remit -> verify, writes AGENT-PROOF.md
node agent-api.mjs serve   # HTTP API on :8787
```

## Transparency
Pre-hackathon foundation: comparison web page, demo.mjs, first testnet
payment (Rise In hackathon). Built during Full Orbit: the entire Agent
Remittance API (quote engine, guardrails, idempotency, structured memos,
receipt verification) and its live proof. FX rates and traditional-cost
percentages are indicative demo figures, not live quotes. Testnet only; a
production version needs licensed anchor on/off-ramps (SEP-24) and KYC/AML.
