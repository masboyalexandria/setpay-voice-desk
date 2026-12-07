// SetPay Voice Desk — conversation brain (pure logic, no Twilio/LLM dependency).
// The hotline does three real jobs by voice:
//   1. Check a payment's status by reference code ("SP-1042").
//   2. Create a payment request (payee name + amount) and read back a new reference.
//   3. Explain the service and hand off gracefully when unsure.
// Design rules (from SetPay's anti-double-payment work): creating a request is
// idempotent per call+amount+payee, amounts are always read back for confirmation
// before anything is recorded, and the agent never invents a status — unknown
// references get an honest "not found".

export function createLedger(seed = []) {
  const payments = new Map(seed.map((p) => [p.ref, { ...p }]));
  let seq = 1043;
  return {
    get(ref) {
      return payments.get(String(ref).toUpperCase()) || null;
    },
    create({ payee, amount, currency = "USDC", idempotencyKey }) {
      if (idempotencyKey) {
        for (const p of payments.values()) {
          if (p.idempotencyKey === idempotencyKey) return { payment: p, created: false };
        }
      }
      const ref = `SP-${seq++}`;
      const payment = { ref, payee, amount, currency, status: "pending", idempotencyKey: idempotencyKey || null };
      payments.set(ref, payment);
      return { payment, created: true };
    },
    size() {
      return payments.size;
    },
  };
}

export const DEMO_SEED = [
  { ref: "SP-1041", payee: "Sari", amount: 25, currency: "USDC", status: "settled" },
  { ref: "SP-1042", payee: "Budi", amount: 40, currency: "USDC", status: "pending" },
];

const REF_RE = /\bSP[-\s]?(\d{4})\b/i;
const AMOUNT_RE = /(\d+(?:[.,]\d+)?)\s*(usdc|usd|dollars?)?/i;

export function parseIntent(text) {
  const t = String(text || "").trim();
  const lower = t.toLowerCase();
  const refMatch = t.match(REF_RE);
  if (refMatch) return { intent: "check_status", ref: `SP-${refMatch[1]}` };
  if (/\b(status|check|where|paid|received)\b/.test(lower)) return { intent: "check_status", ref: null };
  if (/\b(send|pay|create|new payment|request)\b/.test(lower)) {
    const amt = t.match(AMOUNT_RE);
    const payeeMatch = t.match(/\bto\s+([A-Za-z][A-Za-z ]*?)(?:\s+\d|\s*$)/i);
    return {
      intent: "create_payment",
      amount: amt ? Number(amt[1].replace(",", ".")) : null,
      payee: payeeMatch ? payeeMatch[1].trim() : null,
    };
  }
  if (/\b(yes|confirm|correct|ok|okay|sure)\b/.test(lower)) return { intent: "confirm" };
  if (/\b(no|cancel|stop|wrong)\b/.test(lower)) return { intent: "cancel" };
  if (/\b(help|what can you|menu|options)\b/.test(lower)) return { intent: "help" };
  return { intent: "unknown" };
}

// One conversational turn. `state` carries the pending confirmation, if any.
// Returns { reply, state } — reply is what the voice agent speaks.
export function handleTurn(ledger, state, text, callId = "call") {
  const parsed = parseIntent(text);

  if (state?.pendingCreate) {
    if (parsed.intent === "confirm") {
      const { payee, amount } = state.pendingCreate;
      const { payment, created } = ledger.create({
        payee,
        amount,
        idempotencyKey: `${callId}:${payee}:${amount}`,
      });
      return {
        reply: created
          ? `Done. Payment request ${payment.ref} for ${amount} USDC to ${payee} is pending. The payee can now approve it. Anything else?`
          : `That request already exists as ${payment.ref}, so I did not create a duplicate. Anything else?`,
        state: {},
      };
    }
    if (parsed.intent === "cancel") {
      return { reply: "Cancelled. Nothing was recorded. What else can I do?", state: {} };
    }
    return {
      reply: `I have a payment of ${state.pendingCreate.amount} USDC to ${state.pendingCreate.payee} ready. Say yes to confirm, or no to cancel.`,
      state,
    };
  }

  switch (parsed.intent) {
    case "check_status": {
      if (!parsed.ref) return { reply: "Sure. Please say the payment reference, like S P 1042.", state };
      const p = ledger.get(parsed.ref);
      if (!p) return { reply: `I cannot find payment ${parsed.ref}. Please check the reference and try again.`, state };
      return {
        reply: `Payment ${p.ref}: ${p.amount} ${p.currency} to ${p.payee}. Status: ${p.status}. ${p.status === "settled" ? "The money has arrived." : "It is waiting for approval."} Anything else?`,
        state,
      };
    }
    case "create_payment": {
      if (!parsed.amount || !parsed.payee) {
        return { reply: "I can create a payment request. Please say the amount and who it is for, like: pay 25 to Sari.", state };
      }
      return {
        reply: `Let me confirm: ${parsed.amount} USDC to ${parsed.payee}. Say yes to create it, or no to cancel.`,
        state: { pendingCreate: { amount: parsed.amount, payee: parsed.payee } },
      };
    }
    case "help":
      return {
        reply: "I can check a payment by its reference, like S P 1042, or create a new payment request. What would you like to do?",
        state,
      };
    default:
      return {
        reply: "Sorry, I did not catch that. You can ask me to check a payment reference, or to create a payment. What would you like?",
        state,
      };
  }
}

export const GREETING =
  "Hello, this is SetPay Voice Desk. I can check a payment or create a payment request by voice. How can I help?";
