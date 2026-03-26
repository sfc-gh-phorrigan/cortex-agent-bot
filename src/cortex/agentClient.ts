import { config } from "../config";

export interface AgentMessage {
  role: "user" | "assistant";
  content: Array<{ type: "text"; text: string }>;
}

export interface AgentRunRequest {
  thread_id?: number;
  parent_message_id?: number;
  messages: AgentMessage[];
  stream?: boolean;
}

export interface AgentRunResult {
  text: string;
  thinking: string;
  messageId: number | null;
}

/**
 * Call the Cortex Agent :run endpoint with SSE streaming enabled.
 * Collects delta events and returns the aggregated response.
 */
export async function runAgent(
  snowflakeToken: string,
  request: AgentRunRequest
): Promise<AgentRunResult> {
  const url =
    `https://${config.snowflakeAccountUrl}/api/v2/databases/` +
    `${config.cortexAgentDatabase}/schemas/${config.cortexAgentSchema}` +
    `/agents/${config.cortexAgentName}:run`;

  const body: AgentRunRequest = {
    ...request,
    stream: true,
  };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${snowflakeToken}`,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Cortex Agent API error ${response.status}: ${errorText}`
    );
  }

  return parseSSEStream(response);
}

/**
 * Create a new Cortex Agent thread.
 * Returns the thread ID.
 */
export async function createThread(
  snowflakeToken: string
): Promise<number> {
  const url = `https://${config.snowflakeAccountUrl}/api/v2/cortex/threads`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${snowflakeToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to create thread ${response.status}: ${errorText}`);
  }

  const data = (await response.json()) as { thread_id: number };
  return data.thread_id;
}

async function parseSSEStream(response: Response): Promise<AgentRunResult> {
  const { EventSourceParserStream } = await import("eventsource-parser/stream");

  const result: AgentRunResult = {
    text: "",
    thinking: "",
    messageId: null,
  };

  const stream = response.body;
  if (!stream) {
    throw new Error("No response body");
  }

  const eventStream = stream
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream());

  for await (const event of eventStream) {
    if (!event.data) continue;

    let parsed: any;
    try {
      parsed = JSON.parse(event.data);
    } catch {
      continue;
    }

    switch (event.event) {
      case "response.text.delta":
        result.text += parsed.text ?? "";
        break;

      case "response.thinking.delta":
        result.thinking += parsed.text ?? "";
        break;

      case "metadata":
        if (parsed.metadata?.role === "assistant" && parsed.metadata?.message_id) {
          result.messageId = parsed.metadata.message_id;
        }
        break;

      case "response":
        // Final aggregated response — use as fallback if deltas were missed
        if (!result.text && parsed.content) {
          for (const item of parsed.content) {
            if (item.type === "text") {
              result.text += item.text ?? "";
            }
          }
        }
        if (parsed.message_id) {
          result.messageId = parsed.message_id;
        }
        break;

      case "error":
        throw new Error(
          `Agent error: ${parsed.error?.message ?? JSON.stringify(parsed)}`
        );
    }
  }

  return result;
}
