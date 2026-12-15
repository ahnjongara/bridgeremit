# 🌉 BridgeRemit

**A tiny bridge for Indonesian migrant-worker remittances, built on Stellar.**

Submission for the **Build Your Bridge Hackathon** (Rise In × Stellar Chile × Stellar Türkiye) —
**Payments & Remittances track**.

> *Built for workers far from home — and the families waiting for them.*

---

## The problem

Indonesia has millions of migrant workers (in Malaysia, Singapore, Saudi Arabia and beyond) who
send money home every month — and Indonesian families also send money out to relatives working or
studying abroad. Traditional remittance services typically charge **around 5% plus flat fees**,
hide more cost in the **FX margin**, and take **1–3 business days** to settle. For a worker sending
Rp 1,500,000 home, that can mean **Rp 125,000+ gone** before the money even moves.

The expensive, slow part is the *settlement layer* between institutions. That is exactly the layer
Stellar was built to replace.

## What BridgeRemit does

A deliberately tiny demo of the alternative:

1. **Compare** — enter an amount in any of 58 currencies and pick any of 57 destination
   currencies worldwide, from Malaysia, Singapore and Saudi Arabia to the US, the Eurozone,
   Japan, Brazil, Nigeria, Kenya and beyond. The page shows, side by side, what a traditional
   remittance service would charge and deliver versus a Stellar payment: fee, amount the
   recipient actually gets, and speed. (Rates are clearly-labelled *indicative demo figures*,
   not quotes.)
2. **Execute** — press one button and the page runs a **real payment on Stellar testnet** from the
   browser: it creates two throwaway accounts, funds them with **friendbot**, sends XLM between
   them with the memo `BridgeRemit demo`, and shows the **transaction hash** with a
   **Stellar Expert testnet explorer link** anyone can verify.
3. **CLI twin** — `demo.mjs` runs the same end-to-end flow from the command line and writes the
   proof to `PROOF.md`.

## Live demo proof ✅

This is not a mock-up — the CLI demo has already been run against the public testnet:

- **Amount:** 25 XLM (testnet)
- **Memo:** `BridgeRemit demo`
- **From:** `GDYHLJ5QNGX3PAWEIPOP5CDPBJPK4RW2PUOT5YHMNK67TBJEXPG37LHJ`
- **To:** `GCVI2N7QWW25F56NVU5UJRMTV23WZ6L4VTR2GYT7OTRMUVR6Q7GGTWD7`
- **Transaction hash:** `8e6dda2d1b681f7dab8bb89bfcdae9c8963979922d1bf52a36ea59b80f0331f2`
- **Ledger:** 6159179
- **Network fee actually charged:** 100 stroops = **0.00001 XLM**
- **Explorer:** https://stellar.expert/explorer/testnet/tx/8e6dda2d1b681f7dab8bb89bfcdae9c8963979922d1bf52a36ea59b80f0331f2

Full record in [`PROOF.md`](./PROOF.md). Open the explorer link and check it yourself —
the proof lives on the public testnet, not in this repository.

## How to run it

### Browser demo (no install)

Serve the folder with any static file server, e.g.:

```bash
cd stellar-bridge
npx serve .        # or: python3 -m http.server 8000
```

Open the page, then:

1. Type an amount (e.g. `1500000`) and pick a corridor → the comparison table updates live.
2. Press **▶ Run testnet payment** → watch the status box: accounts are generated, funded by
   friendbot, and the payment is submitted. Within seconds you get a tx hash + explorer link.
   *(Screenshot this panel — it is the demo.)*

### CLI demo

```bash
cd stellar-bridge
npm install
node demo.mjs
```

`demo.mjs` generates fresh testnet keypairs into `keys.json` (mode 600, first run only),
funds them via friendbot if needed, sends a 25 XLM testnet payment, prints the tx hash and
explorer link, and refreshes `PROOF.md`.

## Stellar features used

| Feature | Where |
|---|---|
| **Horizon testnet API** (`horizon-testnet.stellar.org`) | Account loading, base-fee fetch, transaction submission, balance checks |
| **Friendbot faucet** | Instant funding of demo testnet accounts |
| **Native XLM payment operation** | The demo transfer itself (1 operation, 100-stroop fee) |
| **Text memo** | `BridgeRemit demo` attached to every demo payment for traceability |
| **Stellar JS SDK** (`@stellar/stellar-sdk`) | Keypair generation, transaction building & signing (CLI + browser via CDN) |
| **Stellar Expert explorer** | Public, third-party verification of every demo transaction |

## Honest limitations / next steps

- Testnet only. A production remittance service needs licensed on/off-ramps (anchors) at both
  ends, KYC/AML, and real FX liquidity — BridgeRemit demos the settlement layer, which is the
  part Stellar makes near-free and near-instant.
- The comparison rates are indicative, hand-set demo numbers, not live market quotes.
- Next steps: SEP-24 anchor integration for IDR on/off-ramp, path payments
  (send IDR-denominated value, deliver MYR/SGD/SAR via Stellar's built-in DEX path finding),
  and a receive-side QR/link flow for families without a wallet.

## Files

| File | What it is |
|---|---|
| `index.html` | The web tool (comparison + live testnet payment), no build step |
| `app.js` | Frontend logic — calculator + in-browser Horizon payment |
| `demo.mjs` | CLI end-to-end testnet payment; writes `PROOF.md` |
| `PROOF.md` | Recorded live testnet transaction proof |
| `keys.json` | **Throwaway testnet demo keys** (mode 600). Testnet only — these accounts hold no real funds and must never be used on mainnet |
| `package.json` | Node project file (`@stellar/stellar-sdk` dependency) |

---

## 🆕 Stellar Hacks: Full Orbit — what is new (Dec 2026)

BridgeRemit started as a Rise In hackathon demo (comparison page + one testnet
payment, above). **New work built during Stellar Hacks: Full Orbit:**

### Agent Remittance API (`agent-api.mjs`)

AI agents are becoming economic actors, but an agent that can move money needs
guardrails. This API lets an agent remit cross-border over Stellar in three
calls — and refuses to overspend:

| Endpoint | What it does |
|---|---|
| `GET /routes` | Supported corridors + indicative rates |
| `GET /quote?from=MYR&to=IDR&amount=500` | Cheapest-route quote: traditional cost vs Stellar cost, what the recipient actually gets, speed |
| `POST /remit` `{from,to,amount,destination?,idempotency_key?}` | Executes a **real Stellar testnet payment** with a structured memo (`BR1\|MYRIDR\|500\|<quote-hash>`), returns a verifiable receipt: tx hash, ledger, fee, explorer link, cost breakdown |
| `GET /receipt/:hash` | Re-verifies any receipt directly on Horizon |

**Agent safety built in:** per-transaction cap (`AGENT_MAX_XLM_PER_TX`, default
50 XLM) and daily cap (`AGENT_DAILY_XLM_LIMIT`, default 200 XLM) checked
*before* signing; idempotency keys so an agent retry never pays twice;
destination address validation; structured memo binds each payment to its quote.

### How to run (one command)

```bash
npm install
node agent-api.mjs demo     # quote -> remit -> verify, writes AGENT-PROOF.md
node agent-api.mjs serve    # HTTP API on :8787 (PORT env to change)
```

### Live proof (new work)

- Corridor MYR→IDR, send 500 MYR: recipient gets **1,924,999.95 IDR** via
  Stellar vs **1,799,875 IDR** traditional (indicative demo rates)
- Settlement: 50 XLM testnet, memo `BR1|MYRIDR|500|4d610d`, fee 100 stroops
- **Tx hash:** `aaec8bfe341271a23340fb73634de45a4c461121cead3b17e90dfde647fcf1af`
- **Explorer:** https://stellar.expert/explorer/testnet/tx/aaec8bfe341271a23340fb73634de45a4c461121cead3b17e90dfde647fcf1af
- Full record: [`AGENT-PROOF.md`](./AGENT-PROOF.md)

### Honest scope

Old (pre-hackathon): comparison web page, `demo.mjs`, first testnet payment.
New (Full Orbit): the whole Agent Remittance API — quote engine, guardrails,
idempotency, structured memos, receipt verification, this proof.
Still mocked/indicative: FX rates and traditional-cost percentages are demo
figures, not live quotes; testnet only; no licensed on/off-ramp anchors yet.
