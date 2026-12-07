// Vercel serverless adapter: TwiML for the Twilio Voice webhook.
// The Conversation Relay websocket itself needs a long-lived host (server.mjs);
// this endpoint proves the exact TwiML a Twilio number will receive and points
// the relay at PUBLIC_HOST when configured.
import { GREETING } from "../voice-desk.js";

export default function handler(req, res) {
  const host = process.env.PUBLIC_HOST || req.headers.host || "localhost:3000";
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="wss://${host}/relay" welcomeGreeting="${GREETING}" />
  </Connect>
</Response>`;
  res.setHeader("content-type", "text/xml");
  res.status(200).send(twiml);
}
