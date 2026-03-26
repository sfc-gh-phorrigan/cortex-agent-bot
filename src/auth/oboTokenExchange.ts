import {
  ConfidentialClientApplication,
  OnBehalfOfRequest,
} from "@azure/msal-node";
import { config } from "../config";

const msalClient = new ConfidentialClientApplication({
  auth: {
    clientId: config.botClientId,
    clientSecret: config.botClientSecret,
    authority: `https://login.microsoftonline.com/${config.tenantId}`,
  },
});

/**
 * Exchange a Teams SSO token for a Snowflake-scoped access token
 * using the OAuth 2.0 On-Behalf-Of flow.
 *
 * The returned token can be used as a Bearer token against the
 * Snowflake REST API (including Cortex Agent endpoints).
 */
export async function exchangeTokenForSnowflake(
  teamsToken: string
): Promise<string> {
  const oboRequest: OnBehalfOfRequest = {
    oboAssertion: teamsToken,
    scopes: [`${config.snowflakeOAuthResourceUri}/session:scope:public`],
  };

  const result = await msalClient.acquireTokenOnBehalfOf(oboRequest);

  if (!result?.accessToken) {
    throw new Error("OBO token exchange failed: no access token returned");
  }

  return result.accessToken;
}
