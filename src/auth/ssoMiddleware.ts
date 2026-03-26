import {
  ActivityTypes,
  StatusCodes,
  TurnContext,
  TokenResponse,
} from "botbuilder";

const SSO_CONNECTION_NAME = "SnowflakeOBO";

/**
 * Attempt to get an SSO token from Teams.
 *
 * If the user has not yet consented, this sends an OAuth card
 * prompting them to sign in and returns null.
 */
export async function getTeamsSsoToken(
  context: TurnContext
): Promise<string | null> {
  // Try the silent token exchange first (Teams SSO)
  const tokenExchangeResource = context.activity.value?.authentication;

  if (tokenExchangeResource?.token) {
    return tokenExchangeResource.token;
  }

  // Try to get token from the bot framework token service
  const adapter = context.adapter as any;

  if (typeof adapter.getUserToken === "function") {
    const tokenResponse: TokenResponse | undefined =
      await adapter.getUserToken(context, SSO_CONNECTION_NAME);

    if (tokenResponse?.token) {
      return tokenResponse.token;
    }
  }

  // No token available — send an OAuth sign-in card
  await sendOAuthCard(context);
  return null;
}

/**
 * Handle the token exchange invoke from Teams SSO.
 * Returns true if the invoke was handled.
 */
export async function handleTokenExchangeInvoke(
  context: TurnContext
): Promise<boolean> {
  if (context.activity.name !== "signin/tokenExchange") {
    return false;
  }

  const adapter = context.adapter as any;

  try {
    await adapter.exchangeToken(
      context,
      SSO_CONNECTION_NAME,
      context.activity.from.id,
      { token: context.activity.value.token }
    );

    await context.sendActivity({
      type: ActivityTypes.InvokeResponse,
      value: { status: StatusCodes.OK, body: {} },
    });
  } catch {
    await context.sendActivity({
      type: ActivityTypes.InvokeResponse,
      value: {
        status: StatusCodes.CONFLICT,
        body: { failureDetail: "Token exchange failed" },
      },
    });
  }

  return true;
}

async function sendOAuthCard(context: TurnContext): Promise<void> {
  const adapter = context.adapter as any;

  if (typeof adapter.signInUser === "function") {
    await adapter.signInUser(context, SSO_CONNECTION_NAME);
  } else {
    await context.sendActivity(
      "Please sign in to connect to Snowflake. " +
        "You should see a sign-in prompt shortly."
    );
  }
}
