import express from "express";
import {
  CloudAdapter,
  ConfigurationBotFrameworkAuthentication,
  ConfigurationBotFrameworkAuthenticationOptions,
} from "botbuilder";
import { config } from "./config";
import { CortexAgentBot } from "./bot";

// Bot Framework auth configuration
const botFrameworkAuth = new ConfigurationBotFrameworkAuthentication(
  {} as ConfigurationBotFrameworkAuthenticationOptions,
  undefined,
  undefined,
  undefined,
  {
    MicrosoftAppId: config.botClientId,
    MicrosoftAppPassword: config.botClientSecret,
    MicrosoftAppTenantId: config.tenantId,
    MicrosoftAppType: "SingleTenant",
  }
);

const adapter = new CloudAdapter(botFrameworkAuth);

// Error handler
adapter.onTurnError = async (context, error) => {
  console.error("[onTurnError]", error);
  await context.sendActivity("Something went wrong. Please try again.");
};

const bot = new CortexAgentBot();

// Express server
const app = express();
app.use(express.json());

// Bot Framework messaging endpoint
app.post("/api/messages", async (req, res) => {
  await adapter.process(req, res, (context) => bot.run(context));
});

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.listen(config.port, () => {
  console.log(`Cortex Agent Bot listening on port ${config.port}`);
  console.log(`Messaging endpoint: http://localhost:${config.port}/api/messages`);
});
