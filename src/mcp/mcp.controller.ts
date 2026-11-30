import type { McpServer } from "@modelcontextprotocol/server";
import type { ctx } from "@/http/ctx";

/**
 * Base class for decorator-driven MCP endpoints.
 *
 * When registered with Rossa, the framework creates a fresh controller and
 * `McpServer` for each request (named after the controller class) and calls
 * {@link McpController["build"]} before serving it.
 * Combine it with the `@mcp("/path")` decorator and register it with
 * `app.registerMCP(MyController)`.
 */
export abstract class McpController {
  /**
   * Builds the MCP server: register tools, resources, and prompts here.
   * Runs once per request via the SDK factory, so async setup is supported.
   * The request context contains values populated by global and controller
   * guards; capture it in tool callbacks for request-scoped authorization or
   * tenant access. The MCP SDK owns the request body; do not consume it in a
   * guard before the handler runs.
   *
   * @param server - MCP server to configure for this exchange.
   * @param ctx - Rossa request context after global and controller guards.
   */
  abstract build(server: McpServer, ctx: ctx): void | Promise<void>;
}
