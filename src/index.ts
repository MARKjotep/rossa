export { Rossa } from "./core/rossa.core";
export { createPlugin, createServiceToken, PluginCleanupError, PluginStartupError } from "./plugins/plugin.main";
export type { RossaPlugin, RossaPluginContext, RossaPluginDisposer, RossaServiceToken } from "./plugins/plugin.main";
export { healthPlugin, requestLoggingPlugin } from "./plugins/built-ins";
export * from "./adapters";
export type {
  RossaOptions,
  RossaWebSocketOptions,
  dev,
  serverOptions,
} from "./core/rossa.core";
export type { ContentEncodingType } from "./http/res/res.compressor";
export { MetricsRegistry, observeDatabase, observeMcpTool, METRIC_HISTOGRAM_BOUNDS_MS } from "./observability";
export type { MetricSnapshot, McpToolOutcomeEvent, ObservabilityEvent, ObservabilityOptions, ObservabilitySink } from "./observability";
export type {
  DiagnosticsGuardSnapshot,
  DiagnosticsPlugin,
  DiagnosticsPluginState,
  DiagnosticsRoute,
  DiagnosticsSnapshot,
} from "./observability/diagnostics";

export { Methods, RouterManager } from "./router";
export type {
  HttpRouteConfig,
  HttpRouteMatch,
  WssBaseController,
  WssRouteConfig,
} from "./router/router.main";
export type { methodsKeys } from "./router/methods.router";
export { route, wss } from "./router/@";
export { operation, operationInput } from "./contracts/operation.contract";
export type {
  HttpOperationDescriptor,
  HttpOperationMethod,
  OperationBody,
  OperationBodyMedia,
  OperationJSONSchema,
  OperationQuery,
  OperationValidator,
  OperationOutput,
  OperationInput,
  OperationResponse,
  OperationSchema,
  OperationSchemaSnapshot,
  OperationSecurityRequirement,
  OperationSpec,
} from "./contracts/operation.contract";
export { generateOpenAPIDocument, openAPIDocsHTML } from "./contracts/openapi";
export type {
  HttpRouteFact,
  OpenAPIDocumentOptions,
  OpenAPIRouterSnapshot,
} from "./contracts/openapi";
export { generateFetchClient, generateTypeScriptFetchClient } from "./contracts/client-generator";
export type { ClientSecurityScheme, FetchClientGeneratorOptions } from "./contracts/client-generator";

export { McpServer } from "@modelcontextprotocol/server";
export { McpController, mcp } from "./mcp";
export type { McpOptions, McpRequestContext, McpServerFactory } from "./mcp";

export * from "./db";

export { use } from "./guard/@/@.guard";
export { createGuard } from "./guard/@/base.guard";
export type {
  BaseConfig,
  GuardConfig,
  GuardFactoryHandler,
  GuardReturnType,
} from "./guard/@/base.guard";
export * from "./guard/auth.guard";
export * from "./guard/cache.guard";
export * from "./guard/content.guard";
export * from "./guard/cookie.guard";
export * from "./guard/cors.guard";
export * from "./guard/csrf.guard";
export * from "./guard/deny.guard";
export * from "./guard/error.guard";
export * from "./guard/header.guard";
export * from "./guard/ip.guard";
export * from "./guard/json.guard";
export * from "./guard/jwt.guard";
export * from "./guard/logger.guard";
export * from "./guard/multipart.guard";
export * from "./guard/queries.guard";
export * from "./guard/rate.guard";
export * from "./guard/response-schema.guard";
export * from "./guard/sanitize.guard";
export * from "./guard/security.guard";
export * from "./guard/session.guard";
export * from "./guard/static.guard";
export * from "./guard/timeout.guard";
export * from "./guard/types.guard";
export * from "./guard/url.guard";
export * from "./guard/urlencoded.guard";
export * from "./schema";

export { JWTAuthService } from "./auth/jwt/jwt-service";
export type {
  JWTConfig,
  JwtRefreshTokenStore,
  RefreshConsumeResult,
  RefreshRejectionReason,
} from "./auth/jwt/jwt-service";
export { JwtEngine } from "./auth/jwt/jwt-engine";
export type { JwtInspection, JwtPayload } from "./auth/jwt/jwt-engine";
export { SessionAuthInterface } from "./auth/session/auth-interface";
export type { AuthConfig } from "./auth/session/auth-interface";
export type {
  SessionStore,
  SessionStoreRecord,
  SessionStoreRef,
  SessionStoreWrite,
  SessionStoreMutation,
} from "./auth/session/session-store";
export { ServerSide } from "./auth/session/server-side";
export type { SessionInstance } from "./auth/session/server-side";
export type {
  SessionConfig,
  SessionContext,
  SessionGuard,
  SessionMount,
} from "./guard/session.guard";

export { ctx } from "./http/ctx";
export { Req } from "./http/req";
export type { AutoBodyOptions, AutoBodyResult } from "./http/req/req.http";
export { Res } from "./http/res";
export { isLocalRedirectTarget, sendError } from "./http/res";
export type { ErrorConfig } from "./http/res";
export type { CookieOptions } from "./http/headr/headr.util";

export { Websocket } from "./wss/websocket.wss";
export type { WssSocketData } from "./wss/websocket.wss";
export { WSSMAN } from "./wss/config.wss";
export {
  SharedWssBackendError,
  TopicStateCapacityError,
  WssManager,
  subManager,
} from "./wss/wss-manager";
export type {
  TopicBroadcastOptions,
  SharedBroadcastResult,
  SharedTopicMember,
  SharedWssOperation,
  TopicMember,
  TopicMembershipSnapshotRequest,
  TopicMembershipSnapshotFrame,
  TopicPresenceEvent,
  TopicPresenceFrame,
  TopicPublishResult,
  TopicPublishStatus,
} from "./wss/wss-manager";
export type { WssSharedStateOptions } from "./wss/wss-manager";
export type {
  TopicHistoryStore,
  WssConfig,
  WssHistoryConfig,
  WssMessageRateLimit,
  WssPresenceOptions,
  WssResourceLimits,
  wssMessage,
} from "./wss/config.wss";
export { DEFAULT_TOPIC_HISTORY_LIMIT } from "./wss/config.wss";

export { Field } from "./services/field.service";
export { Scope } from "./services/scope.service";

export type { TrustProxyPolicy } from "./http/req/client-ip";
export type { RossaTestOptions } from "./core/rossa.core";

// Named public types keep emitted declarations portable for downstream inference.
export type { FileMeta, HeaderObject, RespoOptions } from "./http/res/portable";
export type { Heder } from "./http/headr/headr.@";
