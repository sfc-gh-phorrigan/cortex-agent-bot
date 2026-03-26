import {
  TeamsActivityHandler,
  TurnContext,
  MessageFactory,
} from "botbuilder";
import { getTeamsSsoToken, handleTokenExchangeInvoke } from "./auth/ssoMiddleware";
import { exchangeTokenForSnowflake } from "./auth/oboTokenExchange";
import { runAgent } from "./cortex/agentClient";
import { threadManager } from "./cortex/threadManager";
import { buildResponseCard, buildErrorCard } from "./adaptiveCards/responseCard";

export class CortexAgentBot extends TeamsActivityHandler {
  constructor() {
    super();

    this.onMessage(async (context, next) => {
      const userText = context.activity.text?.trim();

      if (!userText) {
        await next();
        return;
      }

      // Handle "reset" command to clear conversation thread
      if (userText.toLowerCase() === "reset") {
        const conversationId = context.activity.conversation.id;
        threadManager.resetThread(conversationId);
        await context.sendActivity("Conversation reset. Starting fresh.");
        await next();
        return;
      }

      // Step 1: Get Teams SSO token
      const teamsToken = await getTeamsSsoToken(context);
      if (!teamsToken) {
        // OAuth card was sent, waiting for user to sign in
        await next();
        return;
      }

      // Step 2: Exchange for Snowflake token via OBO
      let snowflakeToken: string;
      try {
        snowflakeToken = await exchangeTokenForSnowflake(teamsToken);
      } catch (err: any) {
        console.error("OBO token exchange failed:", err.message);
        const card = buildErrorCard(
          "Authentication failed. Please try again or contact your admin."
        );
        await context.sendActivity(MessageFactory.attachment(card));
        await next();
        return;
      }

      // Step 3: Get or create Cortex thread for this conversation
      const conversationId = context.activity.conversation.id;
      let threadInfo: { threadId: number; parentMessageId: number };
      try {
        threadInfo = await threadManager.getThread(conversationId, snowflakeToken);
      } catch (err: any) {
        console.error("Failed to get/create thread:", err.message);
        const card = buildErrorCard(
          "Failed to initialize conversation with Cortex Agent."
        );
        await context.sendActivity(MessageFactory.attachment(card));
        await next();
        return;
      }

      // Step 4: Send typing indicator and call Cortex Agent
      await context.sendActivity({ type: "typing" });

      try {
        const result = await runAgent(snowflakeToken, {
          thread_id: threadInfo.threadId,
          parent_message_id: threadInfo.parentMessageId,
          messages: [
            {
              role: "user",
              content: [{ type: "text", text: userText }],
            },
          ],
        });

        // Update thread state with the assistant's message ID
        if (result.messageId) {
          threadManager.updateLastMessageId(conversationId, result.messageId);
        }

        // Build and send the response card
        const responseText = result.text || "The agent returned no response.";
        const card = buildResponseCard(
          responseText,
          result.thinking || undefined
        );
        await context.sendActivity(MessageFactory.attachment(card));
      } catch (err: any) {
        console.error("Cortex Agent call failed:", err.message);
        const card = buildErrorCard(
          `Agent error: ${err.message}`
        );
        await context.sendActivity(MessageFactory.attachment(card));
      }

      await next();
    });

    this.onMembersAdded(async (context, next) => {
      for (const member of context.activity.membersAdded ?? []) {
        if (member.id !== context.activity.recipient.id) {
          await context.sendActivity(
            "Hello! I'm connected to a Snowflake Cortex Agent. " +
              "Ask me anything about your sales data.\n\n" +
              "Type **reset** to start a new conversation thread."
          );
        }
      }
      await next();
    });
  }

  /**
   * Handle token exchange invokes from Teams SSO.
   */
  async handleTeamsSigninTokenExchange(
    context: TurnContext
  ): Promise<void> {
    await handleTokenExchangeInvoke(context);
  }
}
