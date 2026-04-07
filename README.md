# Snowflake Cortex Agent — Teams Bot (OBO Flow)

A custom Microsoft Teams bot that connects to Snowflake Cortex Agents using the OAuth 2.0 On-Behalf-Of (OBO) flow. Users ask natural language questions in Teams and get answers powered by Cortex Analyst (structured data) and Cortex Search (unstructured data).

## Architecture
<img width="1875" height="1144" alt="image" src="https://github.com/user-attachments/assets/6d0e5753-8ee9-413b-9eb4-890821026635" />

```
User (Teams)
  │
  ▼
Teams SSO ── user authenticates via Entra ID
  │
  ▼
Bot Backend (Azure App Service / Node.js)
  │
  ├── 1. Receives user's Entra token
  ├── 2. Exchanges token via OBO flow (MSAL)
  │      └── Audience: Snowflake OAuth Resource
  ├── 3. Calls Cortex Agent REST API with Snowflake token
  │      └── Streams SSE response
  └── 4. Returns formatted Adaptive Card to Teams
```

### Auth Flow

1. User sends a message in Teams
2. Teams SSO provides an Entra token scoped to the bot application
3. The bot exchanges that token for a Snowflake-scoped token using the [OBO flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow)
4. The Snowflake-scoped token authenticates against the [Cortex Agent REST API](https://docs.snowflake.com/en/user-guide/snowflake-cortex/cortex-agents-rest-api)
5. Each user's identity flows through end-to-end — Snowflake sees the individual user, not a service account

## Prerequisites

- A Snowflake account with Cortex Agent, Cortex Analyst, and Cortex Search configured
- A Microsoft Entra ID tenant with admin access
- An Azure subscription (for App Service and Bot resource)
- Node.js 20+

## Project Structure

```
├── src/
│   ├── index.ts                 # Express server + Bot Framework adapter
│   ├── bot.ts                   # Message handler — orchestrates auth → agent → response
│   ├── config.ts                # Environment variable loading
│   ├── auth/
│   │   ├── oboTokenExchange.ts  # MSAL OBO: Teams token → Snowflake token
│   │   └── ssoMiddleware.ts     # Teams SSO sign-in handling
│   ├── cortex/
│   │   ├── agentClient.ts       # Cortex Agent REST API client (SSE streaming)
│   │   └── threadManager.ts     # Maps Teams conversations → Cortex threads
│   └── adaptiveCards/
│       └── responseCard.ts      # Adaptive Card formatting
├── appManifest/
│   └── manifest.json            # Teams app manifest (replace placeholders)
├── snowflake-setup.sql          # External OAuth security integration + grants
├── SETUP.md                     # Step-by-step Entra app registration guide
├── .env.example                 # Environment variable template
├── package.json
└── tsconfig.json
```

## Setup

### 1. Entra ID App Registrations

Follow [SETUP.md](SETUP.md) to create:

- **App Registration A** — Snowflake OAuth Resource (exposes `session:scope:public`)
- **App Registration B** — Teams Bot Client (delegated permissions via OBO)
- **Azure Bot** resource linked to App Registration B with Teams channel enabled

### 2. Snowflake Security Integration

Run [snowflake-setup.sql](snowflake-setup.sql) after replacing the placeholder values:

```sql
CREATE OR REPLACE SECURITY INTEGRATION entra_obo_cortex
  TYPE = EXTERNAL_OAUTH
  ENABLED = TRUE
  EXTERNAL_OAUTH_TYPE = AZURE
  EXTERNAL_OAUTH_ISSUER = 'https://sts.windows.net/<TENANT_ID>/'
  EXTERNAL_OAUTH_JWS_KEYS_URL = 'https://login.microsoftonline.com/<TENANT_ID>/discovery/v2.0/keys'
  EXTERNAL_OAUTH_AUDIENCE_LIST = ('<SNOWFLAKE_APPLICATION_ID_URI>')
  EXTERNAL_OAUTH_TOKEN_USER_MAPPING_CLAIM = ('upn', 'email')
  EXTERNAL_OAUTH_SNOWFLAKE_USER_MAPPING_ATTRIBUTE = 'login_name'
  EXTERNAL_OAUTH_ANY_ROLE_MODE = 'ENABLE';
```

Ensure each Snowflake user's `LOGIN_NAME` matches their Entra UPN or email.

### 3. Configure and Deploy

```bash
# Install dependencies
npm install

# Copy environment template and fill in values
cp .env.example .env

# Build
npm run build

# Run locally
npm start

# Or deploy to Azure App Service
az webapp up --name <app-name> --resource-group <rg> --runtime "NODE:22-lts"
```

### 4. Teams App Manifest

1. Open `appManifest/manifest.json`
2. Replace `{{BOT_CLIENT_ID}}`, `{{SNOWFLAKE_OAUTH_RESOURCE_URI}}`, and `{{APP_SERVICE_DOMAIN}}`
3. Add icon files (`color.png` 192x192, `outline.png` 32x32)
4. Zip the `appManifest/` folder
5. Upload via Teams Admin Center or sideload for testing

## Environment Variables

| Variable | Description |
|----------|-------------|
| `TENANT_ID` | Entra tenant ID |
| `BOT_CLIENT_ID` | Bot app registration client ID |
| `BOT_CLIENT_SECRET` | Bot app registration client secret |
| `SNOWFLAKE_ACCOUNT_URL` | Snowflake account URL (e.g., `org-account.snowflakecomputing.com`) |
| `SNOWFLAKE_OAUTH_RESOURCE_URI` | Application ID URI from Snowflake OAuth Resource app registration |
| `CORTEX_AGENT_DATABASE` | Database containing the agent (default: `SALES_INTELLIGENCE`) |
| `CORTEX_AGENT_SCHEMA` | Schema containing the agent (default: `DATA`) |
| `CORTEX_AGENT_NAME` | Agent name (default: `SALES_INTELLIGENCE_AGENT`) |
| `PORT` | Server port (default: `3978`) |

## Usage

Once deployed and added to Teams:

- **Ask questions**: Type any natural language question about your data
- **Multi-turn**: Follow-up questions maintain conversation context via Cortex threads
- **Reset**: Type `reset` to start a new conversation thread

Example questions:
- "What is the largest deal size?"
- "What was the meeting with TechCorp Inc about?"
- "Show the deals that are currently pending"
- "How was the call with SecureBank?"

## Key Differences from the Pre-Built Snowflake Teams App

| | Pre-built App | This Bot |
|---|---|---|
| App registration | Snowflake-owned app IDs | You own and control both registrations |
| Bot backend | Snowflake-hosted | Your Azure App Service |
| Auth flow | Snowflake's bot backend handles token exchange | Direct OBO flow — you control the entire chain |
| Customization | Limited to agent selection | Full control over UX, response formatting, commands |
| Multi-agent | Supported via Snowflake's UI | Extend `bot.ts` to route to different agents |

## Production Considerations

- **Thread storage**: `threadManager.ts` uses an in-memory `Map`. Replace with Redis or Cosmos DB for persistence across restarts and horizontal scaling.
- **Token caching**: MSAL caches tokens in memory by default. Configure a [distributed token cache](https://learn.microsoft.com/en-us/entra/msal/node/how-to-token-caching) for production.
- **Error handling**: Add retry logic for transient Cortex API failures (429, 503).
- **Logging**: Add structured logging (e.g., Application Insights) for monitoring auth failures and agent errors.
- **Secret rotation**: Use Azure Key Vault for `BOT_CLIENT_SECRET` instead of environment variables.
