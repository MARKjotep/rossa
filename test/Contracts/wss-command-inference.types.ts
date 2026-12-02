import type { ChatCommand } from "../../examples/wss/group-chat";

const validCommand: ChatCommand = {
  type: "join",
  conversationId: "conversation-1",
};
void validCommand;

// The compile-time fixture must reject a field that the schema declares as text.
const invalidCommand: ChatCommand = {
  type: "join",
  // @ts-expect-error conversationId is inferred as string | undefined
  conversationId: 42,
};
void invalidCommand;
