// Vercel serverless adapter for the /simulate demo (same tested brain as server.mjs).
// Note: serverless instances are stateless across cold starts, so the demo ledger
// re-seeds per instance. The persistent phone deployment runs server.mjs on a
// long-lived host once the Twilio account is active.
import { createLedger, DEMO_SEED, handleTurn } from "../voice-desk.js";

const ledger = createLedger(DEMO_SEED);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "POST {\"text\":\"check SP-1042\"}" });
    return;
  }
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body || "{}"); } catch { body = {}; }
  }
  const { text, state } = body || {};
  const out = handleTurn(ledger, state || {}, text || "", "simulate");
  res.status(200).json(out);
}
