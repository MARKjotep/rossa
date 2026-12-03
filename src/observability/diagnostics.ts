/** Public, redacted application diagnostics suitable for deterministic JSON output. */
export interface DiagnosticsSnapshot {
  readonly schemaVersion: 1;
  readonly routes: readonly DiagnosticsRoute[];
  readonly guards: DiagnosticsGuardSnapshot;
  readonly plugins: readonly DiagnosticsPlugin[];
}

export interface DiagnosticsRoute {
  readonly transport: "http" | "websocket";
  readonly path: string;
  readonly methods: readonly string[];
  readonly guards: Readonly<Record<string, readonly string[]>>;
}

export interface DiagnosticsGuardSnapshot {
  readonly global: readonly string[];
}

export type DiagnosticsPluginState = "registered" | "starting" | "ready" | "failed" | "disposed";

export interface DiagnosticsPlugin {
  readonly id: string;
  readonly dependencies: readonly string[];
  readonly state: DiagnosticsPluginState;
}

/** Only explicit, bounded identifier metadata may cross the diagnostics boundary. */
export function safeDiagnosticId(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 64 || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value)) {
    return undefined;
  }
  return value;
}

/** Creates an isolated top-level snapshot from already redacted app metadata. */
export function createDiagnosticsSnapshot(
  routes: readonly DiagnosticsRoute[],
  globalGuards: readonly string[],
  plugins: readonly DiagnosticsPlugin[],
): DiagnosticsSnapshot {
  return Object.freeze({
    schemaVersion: 1 as const,
    routes: Object.freeze(routes.map((route) => Object.freeze({
      transport: route.transport,
      path: route.path,
      methods: Object.freeze([...route.methods]),
      guards: Object.freeze(Object.fromEntries(Object.entries(route.guards).map(([scope, ids]) => [
        scope,
        Object.freeze([...ids]),
      ]))),
    }))),
    guards: Object.freeze({ global: Object.freeze([...globalGuards]) }),
    plugins: Object.freeze(plugins.map((plugin) => Object.freeze({
      id: plugin.id,
      dependencies: Object.freeze([...plugin.dependencies]),
      state: plugin.state,
    }))),
  });
}
