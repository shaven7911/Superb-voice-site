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
| `LEAD_WEBHOOK_SECRET` | Sent as `Authorization: Bearer <secret>` and also as `X-Lead-Webhook-Secret`. The webhook should reject requests without the Bearer token. |

Twilio also answers the browser's OPTIONS preflight with `Access-Control-Allow-Origin: *`. This function cannot change that. The POST handler still refuses origins that are not in `ALLOWED_ORIGINS`.

## Deploy with the Twilio CLI

From this folder:

```bash
npm test
twilio login
twilio serverless:deploy
```

`twilio serverless:deploy` reads `.env` and creates a public Function at `/chat`, for example:

```text
https://superb-voice-chat-relay-1234-dev.twil.io/chat
```

The CLI prints the URL. To update a live service later, run `twilio serverless:deploy` again from this folder.

Local run, still from this folder:

```bash
twilio serverless:start
```

That serves the function on port 3000. `http://localhost:3000` is not the origin the browser sends. The page origin is what matters. If the static site is on `http://127.0.0.1:8765`, that origin must be in `ALLOWED_ORIGINS`.

## Deploy with the Serverless REST API

The same file works if you upload it through the API instead of the CLI. The handler is `exports.handler(context, event, callback)`, which is what the Twilio runtime runs for both. There are no npm dependencies and no Twilio Assets. Do not upload `assets/chat.js` or the static site. Those stay on GitHub Pages.

| Repo file | Twilio resource | Path | Visibility |
| --- | --- | --- | --- |
| `chat-relay/functions/chat.js` | Function | `/chat` | `public` |
| none | Asset | none | none |

`/chat` has to be **public**. A browser on superb-voice.com cannot sign requests, so `protected` (Twilio signature required) and `private` (other Functions only) would reject the widget. Origins are still limited to `ALLOWED_ORIGINS` inside the function.

Use an API key from the Twilio console. The upload host is `serverless-upload.twilio.com`. Everything else is `serverless.twilio.com`.

```bash
# 1. Service
curl -X POST "https://serverless.twilio.com/v1/Services" \
  -u "$TWILIO_API_KEY:$TWILIO_API_SECRET" \
  --data-urlencode "UniqueName=superb-voice-chat-relay" \
  --data-urlencode "FriendlyName=Superb Voice chat relay"
# Response includes sid (ZSxxx). Use its environment sid (ZExxx) for variables and the deployment.

# 2. Environment variables. Repeat for each key.
curl -X POST "https://serverless.twilio.com/v1/Services/$SERVICE_SID/Environments/$ENVIRONMENT_SID/Variables" \
  -u "$TWILIO_API_KEY:$TWILIO_API_SECRET" \
  --data-urlencode "Key=XAI_API_KEY" \
  --data-urlencode "Value=$XAI_API_KEY"
# Also create XAI_MODEL, ALLOWED_ORIGINS, LEAD_WEBHOOK_URL, and LEAD_WEBHOOK_SECRET.

# 3. Function resource
curl -X POST "https://serverless.twilio.com/v1/Services/$SERVICE_SID/Functions" \
  -u "$TWILIO_API_KEY:$TWILIO_API_SECRET" \
  --data-urlencode "FriendlyName=chat"
# Response sid is ZHxxx.

# 4. Upload chat-relay/functions/chat.js as a public Function at /chat.
#    Run this from the chat-relay folder.
curl -X POST "https://serverless-upload.twilio.com/v1/Services/$SERVICE_SID/Functions/$FUNCTION_SID/Versions" \
  -u "$TWILIO_API_KEY:$TWILIO_API_SECRET" \
  -F "Content=@functions/chat.js;type=application/javascript" \
  -F "Path=/chat" \
  -F "Visibility=public"
# Response sid is ZNxxx. Do not upload an asset version.

# 5. Build. Omit AssetVersions.
curl -X POST "https://serverless.twilio.com/v1/Services/$SERVICE_SID/Builds" \
  -u "$TWILIO_API_KEY:$TWILIO_API_SECRET" \
  --data-urlencode "FunctionVersions=$FUNCTION_VERSION_SID" \
  --data-urlencode "Runtime=node22" \
  --data-urlencode "Dependencies=[]"
# Poll the build until status is completed. sid is ZBxxx.

# 6. Deploy that build to the environment
curl -X POST "https://serverless.twilio.com/v1/Services/$SERVICE_SID/Environments/$ENVIRONMENT_SID/Deployments" \
  -u "$TWILIO_API_KEY:$TWILIO_API_SECRET" \
  --data-urlencode "BuildSid=$BUILD_SID"
```

The live URL is `https://<service-unique-name>-<random>-<environment>.twil.io/chat`.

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

Headers:

- `Content-Type: application/json`
- `Authorization: Bearer <LEAD_WEBHOOK_SECRET>`
- `X-Lead-Webhook-Secret: <LEAD_WEBHOOK_SECRET>`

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
