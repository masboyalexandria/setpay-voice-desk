// Vercel serverless adapter: liveness check (same contract as server.mjs /health).
import { createLedger, DEMO_SEED } from "../voice-desk.js";

const ledger = createLedger(DEMO_SEED);

export default function handler(req, res) {
  res.status(200).json({ ok: true, payments: ledger.size(), mode: "vercel-demo (phone host: server.mjs)" });
}
