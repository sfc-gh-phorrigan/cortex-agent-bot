import { createThread } from "./agentClient";

interface ThreadState {
  threadId: number;
  lastAssistantMessageId: number;
}

/**
 * Manages the mapping between Teams conversations and Cortex Agent threads.
 *
 * In production, replace this in-memory store with Redis or Cosmos DB
 * for persistence across restarts and scaling.
 */
class ThreadManager {
  private threads = new Map<string, ThreadState>();

  /**
   * Get or create a Cortex thread for a Teams conversation.
   * Returns { threadId, parentMessageId } for the next agent:run call.
   */
  async getThread(
    conversationId: string,
    snowflakeToken: string
  ): Promise<{ threadId: number; parentMessageId: number }> {
    const existing = this.threads.get(conversationId);

    if (existing) {
      return {
        threadId: existing.threadId,
        parentMessageId: existing.lastAssistantMessageId,
      };
    }

    // Create a new Cortex thread
    const threadId = await createThread(snowflakeToken);

    this.threads.set(conversationId, {
      threadId,
      lastAssistantMessageId: 0,
    });

    return { threadId, parentMessageId: 0 };
  }

  /**
   * Update the last assistant message ID after a successful agent:run.
   */
  updateLastMessageId(
    conversationId: string,
    assistantMessageId: number
  ): void {
    const state = this.threads.get(conversationId);
    if (state) {
      state.lastAssistantMessageId = assistantMessageId;
    }
  }

  /**
   * Reset a conversation's thread (start fresh).
   */
  resetThread(conversationId: string): void {
    this.threads.delete(conversationId);
  }
}

export const threadManager = new ThreadManager();
