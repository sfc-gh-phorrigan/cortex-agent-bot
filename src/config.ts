import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const config = {
  // Entra ID / Azure
  tenantId: required("TENANT_ID"),
  botClientId: required("BOT_CLIENT_ID"),
  botClientSecret: required("BOT_CLIENT_SECRET"),

  // Snowflake
  snowflakeAccountUrl: required("SNOWFLAKE_ACCOUNT_URL"),
  snowflakeOAuthResourceUri: required("SNOWFLAKE_OAUTH_RESOURCE_URI"),

  // Cortex Agent
  cortexAgentDatabase: process.env.CORTEX_AGENT_DATABASE ?? "SALES_INTELLIGENCE",
  cortexAgentSchema: process.env.CORTEX_AGENT_SCHEMA ?? "DATA",
  cortexAgentName: process.env.CORTEX_AGENT_NAME ?? "SALES_INTELLIGENCE_AGENT",

  // Server
  port: parseInt(process.env.PORT ?? "3978", 10),
} as const;
