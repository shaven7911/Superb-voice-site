# Superb Voice chat relay

Twilio Serverless function that sits between the website chat bubble and xAI. The system prompt stays here. The static site only sends the visitor's messages.

Deploy this yourself with the Twilio CLI. The website pull request does not turn the bubble on for every visitor.

## What you need

- A Twilio account and the [Twilio CLI](https://www.twilio.com/docs/twilio-cli/getting-started/install)
- The Serverless plugin: `twilio plugins:install @twilio-labs/plugin-serverless`
- An xAI API key from [console.x.ai](https://console.x.ai)
- A URL that should receive leads (optional until you want lead posts)

## Environment variables

Copy the example file and fill it in. `.env` is gitignored.

```bash
cp .env.example .env
```

| Name | Purpose |
| --- | --- |
| `XAI_API_KEY` | xAI secret. The literal `placeholder` skips xAI and returns a canned reply, which is enough to click through the widget. A real key calls the API. |
| `XAI_MODEL` | Chat model id. Default `grok-4.20-0309-non-reasoning`, the lowest-priced non-reasoning model on [xAI's model page](https://docs.x.ai/docs/models) as of 2026-12-07 ($1.25 / $2.50 per 1M input / output tokens under 200k). `grok-4.3` is the same list price if you want a newer model. |
| `ALLOWED_ORIGINS` | Comma-separated browser origins, no trailing slashes. Production values are `https://superb-voice.com` and `https://www.superb-voice.com`. Add `http://127.0.0.1:8765` while testing the static site on your machine. Other origins get HTTP 403 and no chat reply. |
| `LEAD_WEBHOOK_URL` | Where a completed lead is POSTed. Leave blank to skip. |
| `LEAD_WEBHOOK_SECRET` | Sent as the `X-Lead-Webhook-Secret` header. The webhook should reject requests without it. |

Twilio also answers the browser's OPTIONS preflight with `Access-Control-Allow-Origin: *`. This function cannot change that. The POST handler still refuses origins that are not in `ALLOWED_ORIGINS`.

## Deploy

From this folder:

```bash
npm test
twilio login
twilio serverless:deploy
```

`twilio serverless:deploy` reads `.env` and creates a Function named `chat` at a URL like:

```text
https://superb-voice-chat-relay-1234-dev.twil.io/chat
```

The CLI prints the URL. To update a live service later, run `twilio serverless:deploy` again from this folder.

Local run, still from this folder:

```bash
twilio serverless:start
```

That serves the function on port 3000. Put `http://localhost:3000` is not an origin the browser sends; the page origin is what matters. If the static site is on `http://127.0.0.1:8765`, that origin must be in `ALLOWED_ORIGINS`.

## Point the website at the function

In `assets/chat.js`, replace `RELAY_URL` with the printed `/chat` URL. Leave `ENABLED_FOR_EVERYONE` false until Shawn has tested it. Visitors with `?chat=1` see the bubble, and that choice sticks in `localStorage` under `sv_chat`. `?chat=0` hides it again.

Set `ENABLED_FOR_EVERYONE` to `true` only when the bubble should show for everyone.

## Checks before it calls xAI

- Each visitor message is limited to 500 characters.
- After 20 user turns the function stops calling xAI and tells the visitor to call (346) 215-1025.
- Only the last 10 messages are sent, plus the system prompt.
- `max_tokens` is 180.
- A hidden company-website field must be empty.
- `openedAt` must be at least 1.5 seconds ago and no older than 12 hours.
- Client-supplied system messages are dropped.

## Lead webhook

When the model calls `capture_lead` with a name and either a phone number or an email, the function POSTs once for that conversation. The browser remembers `leadSent` for the tab and sends it on later turns so the same chat does not post again. The webhook should also ignore a repeated `conversationId`.

`POST LEAD_WEBHOOK_URL`

Header: `X-Lead-Webhook-Secret: <LEAD_WEBHOOK_SECRET>`

```json
{
  "conversationId": "uuid from the browser tab",
  "name": "Maria Alvarez",
  "phone": "(346) 555-0199",
  "email": "maria@example.com",
  "businessType": "Plumbing",
  "need": "After-hours backup",
  "bestTime": "Tomorrow morning",
  "transcript": "Visitor: ...\nAssistant: ...",
  "source": "superb-voice.com chat",
  "capturedAt": "2026-12-07T18:00:00.000Z"
}
```

Empty fields are `""`. With `XAI_API_KEY=placeholder`, a name plus a phone or email typed in the chat is enough to send this payload, and xAI is not called.

## Request the widget sends

`POST` the function URL, `Content-Type: application/json`.

```json
{
  "messages": [
    { "role": "assistant", "content": "Hi, I'm the Superb Voice assistant." },
    { "role": "user", "content": "Do you cover Pearland?" }
  ],
  "conversationId": "uuid",
  "leadSent": false,
  "openedAt": 1733600000000,
  "company_website": ""
}
```

A success body is `{ "reply": "...", "leadCaptured": false, "showCall": false }`. A relay failure is HTTP 502 `{ "error": "relay" }`. The widget then shows a tap-to-call line for (346) 215-1025.
