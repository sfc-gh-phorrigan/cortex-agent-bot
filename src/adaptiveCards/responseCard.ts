import { CardFactory, Attachment } from "botbuilder";

/**
 * Build an Adaptive Card from a Cortex Agent response.
 */
export function buildResponseCard(
  agentText: string,
  thinkingText?: string
): Attachment {
  const body: any[] = [
    {
      type: "TextBlock",
      text: agentText,
      wrap: true,
      size: "Default",
    },
  ];

  // Optionally show the thinking/reasoning trace in a collapsed section
  if (thinkingText) {
    body.push(
      {
        type: "ActionSet",
        actions: [
          {
            type: "Action.ToggleVisibility",
            title: "Show reasoning",
            targetElements: ["thinkingBlock"],
          },
        ],
      },
      {
        type: "TextBlock",
        id: "thinkingBlock",
        text: thinkingText,
        wrap: true,
        isVisible: false,
        color: "Accent",
        size: "Small",
        isSubtle: true,
      }
    );
  }

  const card = {
    $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
    type: "AdaptiveCard",
    version: "1.5",
    body,
  };

  return CardFactory.adaptiveCard(card);
}

/**
 * Build a simple text-only card for errors or status messages.
 */
export function buildErrorCard(message: string): Attachment {
  const card = {
    $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
    type: "AdaptiveCard",
    version: "1.5",
    body: [
      {
        type: "TextBlock",
        text: `⚠️ ${message}`,
        wrap: true,
        color: "Attention",
      },
    ],
  };

  return CardFactory.adaptiveCard(card);
}
