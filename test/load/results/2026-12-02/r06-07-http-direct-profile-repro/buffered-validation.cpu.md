# CPU Profile

| Duration | Samples | Interval | Functions |
|----------|---------|----------|----------|
| 89.9ms | 38 | 1.0ms | 108 |

**Top 10:** `Cached` 15.1%, `startsWith` 12.9%, `anonymous` 12.1%, `ctx` 7.1%, `drain` 3.2%, `releaseLock` 3.1%, `set` 3.1%, `clone` 3.1%, `_run` 3.0%, `async readBounded` 2.0%

## Hot Functions (Self Time)

| Self% | Self | Total% | Total | Function | Location |
|------:|-----:|-------:|------:|----------|----------|
| 15.1% | 13.6ms | 15.1% | 13.6ms | `Cached` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:35` |
| 12.9% | 11.6ms | 12.9% | 11.6ms | `startsWith` | `[native code]` |
| 12.1% | 10.9ms | 46.7% | 42.0ms | `anonymous` | `[native code]` |
| 7.1% | 6.3ms | 7.1% | 6.3ms | `ctx` | `/Users/Marky/Desktop/$/rossa/src/http/ctx/ctx.http.ts:37` |
| 3.2% | 2.9ms | 3.2% | 2.9ms | `drain` | `[native code]` |
| 3.1% | 2.8ms | 3.1% | 2.8ms | `releaseLock` | `[native code]` |
| 3.1% | 2.8ms | 3.1% | 2.8ms | `set` | `[native code]` |
| 3.1% | 2.8ms | 3.1% | 2.8ms | `clone` | `[native code]` |
| 3.0% | 2.7ms | 3.0% | 2.7ms | `_run` | `/Users/Marky/Desktop/$/rossa/src/schema/types.ts` |
| 2.0% | 1.8ms | 2.0% | 1.8ms | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:31` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `TextDecoder` | `[native code]` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `parse` | `[native code]` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `__copyProps` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs` |
| 1.9% | 1.7ms | 20.6% | 18.6ms | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:40` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:2163` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `cloneObject` | `[native code]` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 1.8% | 1.6ms | 1.8% | 1.6ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:16` |
| 1.8% | 1.6ms | 8.5% | 7.6ms | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:58` |
| 1.7% | 1.5ms | 1.7% | 1.5ms | `getPrototypeOf` | `[native code]` |
| 1.7% | 1.5ms | 1.7% | 1.5ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` |
| 1.6% | 1.5ms | 17.4% | 15.6ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:26` |
| 1.6% | 1.5ms | 1.6% | 1.5ms | `get` | `[native code]` |
| 1.6% | 1.4ms | 1.6% | 1.4ms | `encode` | `[native code]` |
| 1.6% | 1.4ms | 1.6% | 1.4ms | `stringify` | `[native code]` |
| 1.6% | 1.4ms | 3.0% | 2.7ms | `Heder` | `[native code]` |
| 1.4% | 1.3ms | 4.6% | 4.2ms | `getReader` | `[native code]` |
| 1.4% | 1.3ms | 1.4% | 1.3ms | `register` | `/Users/Marky/Desktop/$/rossa/src/router/router.main.ts` |
| 1.3% | 1.2ms | 1.3% | 1.2ms | `Utils` | `[native code]` |
| 1.3% | 1.2ms | 1.3% | 1.2ms | `read` | `[native code]` |

## Call Tree (Total Time)

| Total% | Total | Self% | Self | Function | Location |
|-------:|------:|------:|-----:|----------|----------|
| 46.7% | 42.0ms | 12.1% | 10.9ms | `anonymous` | `[native code]` |
| 25.6% | 23.0ms | 0.0% | 0us | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:286` |
| 22.7% | 20.4ms | 0.0% | 0us | `async runGlobalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` |
| 20.7% | 18.6ms | 0.0% | 0us | `async interceptor` | `/Users/Marky/Desktop/$/rossa/src/guard/@/base.guard.ts:83` |
| 20.6% | 18.6ms | 1.9% | 1.7ms | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:40` |
| 20.6% | 18.6ms | 0.0% | 0us | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:43` |
| 17.4% | 15.6ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` |
| 17.4% | 15.6ms | 1.6% | 1.5ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:26` |
| 16.5% | 14.9ms | 0.0% | 0us | `init` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:65` |
| 15.1% | 13.6ms | 0.0% | 0us | `cached` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:48` |
| 15.1% | 13.6ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:218` |
| 15.1% | 13.6ms | 15.1% | 13.6ms | `Cached` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:35` |
| 12.9% | 11.6ms | 0.0% | 0us | `(anonymous)` | `node:zlib:485` |
| 12.9% | 11.6ms | 0.0% | 0us | `node:zlib` | `node:zlib:485` |
| 12.9% | 11.6ms | 0.0% | 0us | `map` | `[native code]` |
| 12.9% | 11.6ms | 12.9% | 11.6ms | `startsWith` | `[native code]` |
| 11.9% | 10.7ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:50` |
| 11.6% | 10.5ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:121` |
| 10.1% | 9.1ms | 0.0% | 0us | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:277` |
| 8.7% | 7.8ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:46` |
| 8.6% | 7.7ms | 0.0% | 0us | `internal:streams/transform` | `internal:streams/transform:2` |
| 8.6% | 7.7ms | 0.0% | 0us | `internal:streams/duplex` | `internal:streams/duplex:2` |
| 8.6% | 7.7ms | 0.0% | 0us | `internal:streams/lazy_transform` | `internal:streams/lazy_transform:2` |
| 8.6% | 7.7ms | 0.0% | 0us | `node:crypto` | `node:crypto:2` |
| 8.5% | 7.7ms | 0.0% | 0us | `async processRouter` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:210` |
| 8.5% | 7.6ms | 1.8% | 1.6ms | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:58` |
| 7.7% | 6.9ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs:8` |
| 7.1% | 6.3ms | 7.1% | 6.3ms | `ctx` | `/Users/Marky/Desktop/$/rossa/src/http/ctx/ctx.http.ts:37` |
| 6.9% | 6.2ms | 0.0% | 0us | `async pipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:156` |
| 6.9% | 6.2ms | 0.0% | 0us | `async pipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:158` |
| 6.8% | 6.1ms | 0.0% | 0us | `internal:streams/legacy` | `internal:streams/legacy:2` |
| 6.6% | 5.9ms | 0.0% | 0us | `async runLocalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` |
| 5.2% | 4.7ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:149` |
| 4.6% | 4.2ms | 0.0% | 0us | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:34` |
| 4.6% | 4.2ms | 1.4% | 1.3ms | `getReader` | `[native code]` |
| 3.4% | 3.1ms | 0.0% | 0us | `bun:sql` | `bun:sql:7` |
| 3.4% | 3.1ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts:1` |
| 3.3% | 2.9ms | 0.0% | 0us | `_assemble` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:508` |
| 3.3% | 2.9ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:201` |
| 3.3% | 2.9ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` |
| 3.3% | 2.9ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:127` |
| 3.3% | 2.9ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:110` |
| 3.2% | 2.9ms | 3.2% | 2.9ms | `drain` | `[native code]` |
| 3.1% | 2.8ms | 0.0% | 0us | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:49` |
| 3.1% | 2.8ms | 3.1% | 2.8ms | `releaseLock` | `[native code]` |
| 3.1% | 2.8ms | 0.0% | 0us | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:55` |
| 3.1% | 2.8ms | 3.1% | 2.8ms | `set` | `[native code]` |
| 3.1% | 2.8ms | 3.1% | 2.8ms | `clone` | `[native code]` |
| 3.0% | 2.7ms | 3.0% | 2.7ms | `_run` | `/Users/Marky/Desktop/$/rossa/src/schema/types.ts` |
| 3.0% | 2.7ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:124` |
| 3.0% | 2.7ms | 0.0% | 0us | `async conforms` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:64` |
| 3.0% | 2.7ms | 0.0% | 0us | `async conforms` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:74` |
| 3.0% | 2.7ms | 0.0% | 0us | `safeParse` | `/Users/Marky/Desktop/$/rossa/src/schema/types.ts:253` |
| 3.0% | 2.7ms | 0.0% | 0us | `ctx` | `/Users/Marky/Desktop/$/rossa/src/http/ctx/ctx.http.ts:39` |
| 3.0% | 2.7ms | 1.6% | 1.4ms | `Heder` | `[native code]` |
| 2.0% | 1.8ms | 2.0% | 1.8ms | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:31` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `TextDecoder` | `[native code]` |
| 1.9% | 1.7ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:122` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `parse` | `[native code]` |
| 1.9% | 1.7ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:123` |
| 1.9% | 1.7ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:7106` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `__copyProps` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs` |
| 1.9% | 1.7ms | 0.0% | 0us | `_default` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1283` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:2163` |
| 1.9% | 1.7ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1276` |
| 1.9% | 1.7ms | 0.0% | 0us | `bound default` | `[native code]` |
| 1.9% | 1.7ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:760` |
| 1.9% | 1.7ms | 0.0% | 0us | `ZodDefault` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 1.9% | 1.7ms | 0.0% | 0us | `match` | `/Users/Marky/Desktop/$/rossa/src/router/router.main.ts:423` |
| 1.9% | 1.7ms | 0.0% | 0us | `async processRouter` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:188` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `cloneObject` | `[native code]` |
| 1.9% | 1.7ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6283` |
| 1.9% | 1.7ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:5858` |
| 1.9% | 1.7ms | 1.9% | 1.7ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 1.9% | 1.7ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7879` |
| 1.9% | 1.7ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6017` |
| 1.8% | 1.6ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1005` |
| 1.8% | 1.6ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1088` |
| 1.8% | 1.6ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:851` |
| 1.8% | 1.6ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:1411` |
| 1.8% | 1.6ms | 1.8% | 1.6ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:16` |
| 1.8% | 1.6ms | 0.0% | 0us | `clone` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:334` |
| 1.8% | 1.6ms | 0.0% | 0us | `ZodObject` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 1.8% | 1.6ms | 0.0% | 0us | `bound merge` | `[native code]` |
| 1.8% | 1.6ms | 0.0% | 0us | `internal:streams/readable` | `internal:streams/readable:2` |
| 1.7% | 1.5ms | 0.0% | 0us | `_unknown` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:460` |
| 1.7% | 1.5ms | 1.7% | 1.5ms | `getPrototypeOf` | `[native code]` |
| 1.7% | 1.5ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:775` |
| 1.7% | 1.5ms | 0.0% | 0us | `init` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:68` |
| 1.7% | 1.5ms | 0.0% | 0us | `ZodUnknown` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 1.7% | 1.5ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:296` |
| 1.7% | 1.5ms | 0.0% | 0us | `looseObject` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:922` |
| 1.7% | 1.5ms | 0.0% | 0us | `ZodUnion` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 1.7% | 1.5ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:927` |
| 1.7% | 1.5ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:119` |
| 1.7% | 1.5ms | 0.0% | 0us | `union` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:933` |
| 1.7% | 1.5ms | 1.7% | 1.5ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` |
| 1.6% | 1.5ms | 0.0% | 0us | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:278` |
| 1.6% | 1.5ms | 1.6% | 1.5ms | `get` | `[native code]` |
| 1.6% | 1.5ms | 0.0% | 0us | `res` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:331` |
| 1.6% | 1.4ms | 1.6% | 1.4ms | `encode` | `[native code]` |
| 1.6% | 1.4ms | 0.0% | 0us | `toUint8` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts:97` |
| 1.6% | 1.4ms | 1.6% | 1.4ms | `stringify` | `[native code]` |
| 1.4% | 1.3ms | 1.4% | 1.3ms | `register` | `/Users/Marky/Desktop/$/rossa/src/router/router.main.ts` |
| 1.4% | 1.3ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:29` |
| 1.3% | 1.2ms | 1.3% | 1.2ms | `Utils` | `[native code]` |
| 1.3% | 1.2ms | 1.3% | 1.2ms | `read` | `[native code]` |
| 1.3% | 1.2ms | 0.0% | 0us | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:39` |

## Function Details

### `Cached`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:35` | Self: 15.1% (13.6ms) | Total: 15.1% (13.6ms) | Samples: 1

**Called by:**
- `cached` (1)

### `startsWith`
`[native code]` | Self: 12.9% (11.6ms) | Total: 12.9% (11.6ms) | Samples: 1

**Called by:**
- `(anonymous)` (1)

### `anonymous`
`[native code]` | Self: 12.1% (10.9ms) | Total: 46.7% (42.0ms) | Samples: 4

**Called by:**
- `bun:sql` (2)
- `node:crypto` (2)
- `internal:streams/duplex` (2)
- `internal:streams/transform` (2)
- `internal:streams/lazy_transform` (2)
- `internal:streams/legacy` (1)
- `internal:streams/readable` (1)

**Calls:**
- `internal:streams/duplex` (2)
- `internal:streams/transform` (2)
- `internal:streams/lazy_transform` (2)
- `internal:streams/legacy` (1)
- `internal:streams/readable` (1)

### `ctx`
`/Users/Marky/Desktop/$/rossa/src/http/ctx/ctx.http.ts:37` | Self: 7.1% (6.3ms) | Total: 7.1% (6.3ms) | Samples: 2

**Called by:**
- `async test` (2)

### `drain`
`[native code]` | Self: 3.2% (2.9ms) | Total: 3.2% (2.9ms) | Samples: 2

**Called by:**
- `getReader` (2)

### `releaseLock`
`[native code]` | Self: 3.1% (2.8ms) | Total: 3.1% (2.8ms) | Samples: 2

**Called by:**
- `async readBounded` (2)

### `set`
`[native code]` | Self: 3.1% (2.8ms) | Total: 3.1% (2.8ms) | Samples: 2

**Called by:**
- `async readBounded` (2)

### `clone`
`[native code]` | Self: 3.1% (2.8ms) | Total: 3.1% (2.8ms) | Samples: 2

**Called by:**
- `async (anonymous)` (2)

### `_run`
`/Users/Marky/Desktop/$/rossa/src/schema/types.ts` | Self: 3.0% (2.7ms) | Total: 3.0% (2.7ms) | Samples: 1

**Called by:**
- `safeParse` (1)

### `async readBounded`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:31` | Self: 2.0% (1.8ms) | Total: 2.0% (1.8ms) | Samples: 1

**Called by:**
- `async readBounded` (1)

### `TextDecoder`
`[native code]` | Self: 1.9% (1.7ms) | Total: 1.9% (1.7ms) | Samples: 1

**Called by:**
- `async (anonymous)` (1)

### `parse`
`[native code]` | Self: 1.9% (1.7ms) | Total: 1.9% (1.7ms) | Samples: 1

**Called by:**
- `async (anonymous)` (1)

### `__copyProps`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs` | Self: 1.9% (1.7ms) | Total: 1.9% (1.7ms) | Samples: 1

**Called by:**
- `(module)` (1)

### `async one`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:40` | Self: 1.9% (1.7ms) | Total: 20.6% (18.6ms) | Samples: 1

**Called by:**
- `async one` (10)

**Calls:**
- `async test` (9)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:2163` | Self: 1.9% (1.7ms) | Total: 1.9% (1.7ms) | Samples: 1

**Called by:**
- `init` (1)

### `cloneObject`
`[native code]` | Self: 1.9% (1.7ms) | Total: 1.9% (1.7ms) | Samples: 1

**Called by:**
- `match` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` | Self: 1.9% (1.7ms) | Total: 1.9% (1.7ms) | Samples: 1

**Called by:**
- `(anonymous)` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:16` | Self: 1.8% (1.6ms) | Total: 1.8% (1.6ms) | Samples: 1

**Called by:**
- `init` (1)

### `async readBounded`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:58` | Self: 1.8% (1.6ms) | Total: 8.5% (7.6ms) | Samples: 1

**Called by:**
- `async (anonymous)` (5)

**Calls:**
- `async readBounded` (3)
- `async readBounded` (1)

### `getPrototypeOf`
`[native code]` | Self: 1.7% (1.5ms) | Total: 1.7% (1.5ms) | Samples: 1

**Called by:**
- `init` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` | Self: 1.7% (1.5ms) | Total: 1.7% (1.5ms) | Samples: 1

**Called by:**
- `init` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:26` | Self: 1.6% (1.5ms) | Total: 17.4% (15.6ms) | Samples: 1

**Called by:**
- `async interceptor` (10)

**Calls:**
- `async runGlobalPipeline` (9)

### `get`
`[native code]` | Self: 1.6% (1.5ms) | Total: 1.6% (1.5ms) | Samples: 1

**Called by:**
- `res` (1)

### `encode`
`[native code]` | Self: 1.6% (1.4ms) | Total: 1.6% (1.4ms) | Samples: 1

**Called by:**
- `_assemble` (1)

### `stringify`
`[native code]` | Self: 1.6% (1.4ms) | Total: 1.6% (1.4ms) | Samples: 1

**Called by:**
- `toUint8` (1)

### `Heder`
`[native code]` | Self: 1.6% (1.4ms) | Total: 3.0% (2.7ms) | Samples: 1

**Called by:**
- `ctx` (2)

**Calls:**
- `Utils` (1)

### `getReader`
`[native code]` | Self: 1.4% (1.3ms) | Total: 4.6% (4.2ms) | Samples: 1

**Called by:**
- `async readBounded` (3)

**Calls:**
- `drain` (2)

### `register`
`/Users/Marky/Desktop/$/rossa/src/router/router.main.ts` | Self: 1.4% (1.3ms) | Total: 1.4% (1.3ms) | Samples: 1

**Called by:**
- `(module)` (1)

### `Utils`
`[native code]` | Self: 1.3% (1.2ms) | Total: 1.3% (1.2ms) | Samples: 1

**Called by:**
- `Heder` (1)

### `read`
`[native code]` | Self: 1.3% (1.2ms) | Total: 1.3% (1.2ms) | Samples: 1

**Called by:**
- `async readBounded` (1)

### `cached`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:48` | Self: 0.0% (0us) | Total: 15.1% (13.6ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `Cached` (1)

### `bun:sql`
`bun:sql:7` | Self: 0.0% (0us) | Total: 3.4% (3.1ms) | Samples: 0

**Called by:**
- `(module)` (2)

**Calls:**
- `anonymous` (2)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:124` | Self: 0.0% (0us) | Total: 3.0% (2.7ms) | Samples: 0

**Calls:**
- `async conforms` (1)

### `map`
`[native code]` | Self: 0.0% (0us) | Total: 12.9% (11.6ms) | Samples: 0

**Called by:**
- `node:zlib` (1)

**Calls:**
- `(anonymous)` (1)

### `bound merge`
`[native code]` | Self: 0.0% (0us) | Total: 1.8% (1.6ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `clone` (1)

### `(anonymous)`
`node:zlib:485` | Self: 0.0% (0us) | Total: 12.9% (11.6ms) | Samples: 0

**Called by:**
- `map` (1)

**Calls:**
- `startsWith` (1)

### `async readBounded`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:49` | Self: 0.0% (0us) | Total: 3.1% (2.8ms) | Samples: 0

**Calls:**
- `releaseLock` (2)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:110` | Self: 0.0% (0us) | Total: 3.3% (2.9ms) | Samples: 0

**Called by:**
- `async (anonymous)` (2)

**Calls:**
- `async runLocalPipeline` (2)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:29` | Self: 0.0% (0us) | Total: 1.4% (1.3ms) | Samples: 0

**Calls:**
- `register` (1)

### `async readBounded`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:55` | Self: 0.0% (0us) | Total: 3.1% (2.8ms) | Samples: 0

**Calls:**
- `set` (2)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:775` | Self: 0.0% (0us) | Total: 1.7% (1.5ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:127` | Self: 0.0% (0us) | Total: 3.3% (2.9ms) | Samples: 0

**Called by:**
- `async interceptor` (2)

**Calls:**
- `async (anonymous)` (2)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:46` | Self: 0.0% (0us) | Total: 8.7% (7.8ms) | Samples: 0

**Calls:**
- `async one` (3)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:1411` | Self: 0.0% (0us) | Total: 1.8% (1.6ms) | Samples: 0

**Calls:**
- `bound merge` (1)

### `async interceptor`
`/Users/Marky/Desktop/$/rossa/src/guard/@/base.guard.ts:83` | Self: 0.0% (0us) | Total: 20.7% (18.6ms) | Samples: 0

**Called by:**
- `async (anonymous)` (10)
- `async (anonymous)` (2)

**Calls:**
- `async (anonymous)` (10)
- `async (anonymous)` (2)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:5858` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1005` | Self: 0.0% (0us) | Total: 1.8% (1.6ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:119` | Self: 0.0% (0us) | Total: 1.7% (1.5ms) | Samples: 0

**Calls:**
- `union` (1)

### `node:zlib`
`node:zlib:485` | Self: 0.0% (0us) | Total: 12.9% (11.6ms) | Samples: 0

**Calls:**
- `map` (1)

### `_assemble`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:508` | Self: 0.0% (0us) | Total: 3.3% (2.9ms) | Samples: 0

**Called by:**
- `async (anonymous)` (2)

**Calls:**
- `toUint8` (1)
- `encode` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:50` | Self: 0.0% (0us) | Total: 11.9% (10.7ms) | Samples: 0

**Calls:**
- `async one` (7)

### `init`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:65` | Self: 0.0% (0us) | Total: 16.5% (14.9ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)
- `ZodUnion` (1)
- `(anonymous)` (1)
- `ZodObject` (1)
- `(anonymous)` (1)
- `ZodUnknown` (1)
- `ZodDefault` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts:1` | Self: 0.0% (0us) | Total: 3.4% (3.1ms) | Samples: 0

**Calls:**
- `bun:sql` (2)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:278` | Self: 0.0% (0us) | Total: 1.6% (1.5ms) | Samples: 0

**Called by:**
- `async test` (1)

**Calls:**
- `res` (1)

### `looseObject`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:922` | Self: 0.0% (0us) | Total: 1.7% (1.5ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `_unknown` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` | Self: 0.0% (0us) | Total: 3.3% (2.9ms) | Samples: 0

**Called by:**
- `async runLocalPipeline` (2)

**Calls:**
- `async interceptor` (2)

### `bound default`
`[native code]` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `_default` (1)

### `ctx`
`/Users/Marky/Desktop/$/rossa/src/http/ctx/ctx.http.ts:39` | Self: 0.0% (0us) | Total: 3.0% (2.7ms) | Samples: 0

**Called by:**
- `async test` (2)

**Calls:**
- `Heder` (2)

### `toUint8`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts:97` | Self: 0.0% (0us) | Total: 1.6% (1.4ms) | Samples: 0

**Called by:**
- `_assemble` (1)

**Calls:**
- `stringify` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7879` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Calls:**
- `(anonymous)` (1)

### `internal:streams/lazy_transform`
`internal:streams/lazy_transform:2` | Self: 0.0% (0us) | Total: 8.6% (7.7ms) | Samples: 0

**Called by:**
- `anonymous` (2)

**Calls:**
- `anonymous` (2)

### `async pipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:158` | Self: 0.0% (0us) | Total: 6.9% (6.2ms) | Samples: 0

**Called by:**
- `async test` (4)

**Calls:**
- `async pipeline` (4)

### `async one`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:43` | Self: 0.0% (0us) | Total: 20.6% (18.6ms) | Samples: 0

**Called by:**
- `(module)` (7)
- `(module)` (3)

**Calls:**
- `async one` (10)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:122` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Calls:**
- `TextDecoder` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:123` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Calls:**
- `parse` (1)

### `async conforms`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:74` | Self: 0.0% (0us) | Total: 3.0% (2.7ms) | Samples: 0

**Called by:**
- `async (anonymous)` (1)

**Calls:**
- `async conforms` (1)

### `async readBounded`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:34` | Self: 0.0% (0us) | Total: 4.6% (4.2ms) | Samples: 0

**Called by:**
- `async readBounded` (3)

**Calls:**
- `getReader` (3)

### `async conforms`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:64` | Self: 0.0% (0us) | Total: 3.0% (2.7ms) | Samples: 0

**Called by:**
- `async conforms` (1)

**Calls:**
- `safeParse` (1)

### `async readBounded`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:39` | Self: 0.0% (0us) | Total: 1.3% (1.2ms) | Samples: 0

**Calls:**
- `read` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:851` | Self: 0.0% (0us) | Total: 1.8% (1.6ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `async runGlobalPipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` | Self: 0.0% (0us) | Total: 22.7% (20.4ms) | Samples: 0

**Called by:**
- `async (anonymous)` (9)
- `async pipeline` (4)

**Calls:**
- `async (anonymous)` (10)
- `async (anonymous)` (3)

### `async processRouter`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:210` | Self: 0.0% (0us) | Total: 8.5% (7.7ms) | Samples: 0

**Called by:**
- `async (anonymous)` (3)
- `async processRouter` (2)

**Calls:**
- `async processRouter` (2)
- `async runLocalPipeline` (2)
- `async processRouter` (1)

### `internal:streams/duplex`
`internal:streams/duplex:2` | Self: 0.0% (0us) | Total: 8.6% (7.7ms) | Samples: 0

**Called by:**
- `anonymous` (2)

**Calls:**
- `anonymous` (2)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:218` | Self: 0.0% (0us) | Total: 15.1% (13.6ms) | Samples: 0

**Calls:**
- `cached` (1)

### `safeParse`
`/Users/Marky/Desktop/$/rossa/src/schema/types.ts:253` | Self: 0.0% (0us) | Total: 3.0% (2.7ms) | Samples: 0

**Called by:**
- `async conforms` (1)

**Calls:**
- `_run` (1)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:277` | Self: 0.0% (0us) | Total: 10.1% (9.1ms) | Samples: 0

**Called by:**
- `async test` (4)

**Calls:**
- `ctx` (2)
- `ctx` (2)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6283` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `_default`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1283` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Called by:**
- `bound default` (1)

**Calls:**
- `ZodDefault` (1)

### `async pipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:156` | Self: 0.0% (0us) | Total: 6.9% (6.2ms) | Samples: 0

**Called by:**
- `async pipeline` (4)

**Calls:**
- `async runGlobalPipeline` (4)

### `clone`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:334` | Self: 0.0% (0us) | Total: 1.8% (1.6ms) | Samples: 0

**Called by:**
- `bound merge` (1)

**Calls:**
- `ZodObject` (1)

### `ZodObject`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 1.8% (1.6ms) | Samples: 0

**Called by:**
- `clone` (1)

**Calls:**
- `init` (1)

### `init`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:68` | Self: 0.0% (0us) | Total: 1.7% (1.5ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `getPrototypeOf` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6017` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:201` | Self: 0.0% (0us) | Total: 3.3% (2.9ms) | Samples: 0

**Called by:**
- `async runLocalPipeline` (2)

**Calls:**
- `_assemble` (2)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:7106` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Calls:**
- `__copyProps` (1)

### `_unknown`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:460` | Self: 0.0% (0us) | Total: 1.7% (1.5ms) | Samples: 0

**Called by:**
- `looseObject` (1)

**Calls:**
- `ZodUnknown` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:149` | Self: 0.0% (0us) | Total: 5.2% (4.7ms) | Samples: 0

**Called by:**
- `async runGlobalPipeline` (3)

**Calls:**
- `async processRouter` (3)

### `internal:streams/legacy`
`internal:streams/legacy:2` | Self: 0.0% (0us) | Total: 6.8% (6.1ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `async processRouter`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:188` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Called by:**
- `async processRouter` (1)

**Calls:**
- `match` (1)

### `ZodUnion`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 1.7% (1.5ms) | Samples: 0

**Called by:**
- `union` (1)

**Calls:**
- `init` (1)

### `internal:streams/transform`
`internal:streams/transform:2` | Self: 0.0% (0us) | Total: 8.6% (7.7ms) | Samples: 0

**Called by:**
- `anonymous` (2)

**Calls:**
- `anonymous` (2)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1088` | Self: 0.0% (0us) | Total: 1.8% (1.6ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:760` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Calls:**
- `bound default` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:927` | Self: 0.0% (0us) | Total: 1.7% (1.5ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `match`
`/Users/Marky/Desktop/$/rossa/src/router/router.main.ts:423` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Called by:**
- `async processRouter` (1)

**Calls:**
- `cloneObject` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:121` | Self: 0.0% (0us) | Total: 11.6% (10.5ms) | Samples: 0

**Calls:**
- `async readBounded` (5)
- `clone` (2)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1276` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `ZodUnknown`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 1.7% (1.5ms) | Samples: 0

**Called by:**
- `_unknown` (1)

**Calls:**
- `init` (1)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:286` | Self: 0.0% (0us) | Total: 25.6% (23.0ms) | Samples: 0

**Called by:**
- `async one` (9)
- `async test` (4)

**Calls:**
- `async test` (4)
- `async pipeline` (4)
- `async test` (4)
- `async test` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:296` | Self: 0.0% (0us) | Total: 1.7% (1.5ms) | Samples: 0

**Calls:**
- `looseObject` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs:8` | Self: 0.0% (0us) | Total: 7.7% (6.9ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(module)` (1)
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)

### `union`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:933` | Self: 0.0% (0us) | Total: 1.7% (1.5ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `ZodUnion` (1)

### `node:crypto`
`node:crypto:2` | Self: 0.0% (0us) | Total: 8.6% (7.7ms) | Samples: 0

**Calls:**
- `anonymous` (2)

### `res`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:331` | Self: 0.0% (0us) | Total: 1.6% (1.5ms) | Samples: 0

**Called by:**
- `async test` (1)

**Calls:**
- `get` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` | Self: 0.0% (0us) | Total: 17.4% (15.6ms) | Samples: 0

**Called by:**
- `async runGlobalPipeline` (10)

**Calls:**
- `async interceptor` (10)

### `async runLocalPipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` | Self: 0.0% (0us) | Total: 6.6% (5.9ms) | Samples: 0

**Called by:**
- `async processRouter` (2)
- `async (anonymous)` (2)

**Calls:**
- `async (anonymous)` (2)
- `async (anonymous)` (2)

### `ZodDefault`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 1.9% (1.7ms) | Samples: 0

**Called by:**
- `_default` (1)

**Calls:**
- `init` (1)

### `internal:streams/readable`
`internal:streams/readable:2` | Self: 0.0% (0us) | Total: 1.8% (1.6ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

## Files

| Self% | Self | File |
|------:|-----:|------|
| 56.2% | 50.5ms | `[native code]` |
| 15.1% | 13.6ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js` |
| 7.1% | 6.3ms | `/Users/Marky/Desktop/$/rossa/src/http/ctx/ctx.http.ts` |
| 5.5% | 4.9ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` |
| 3.8% | 3.4ms | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts` |
| 3.6% | 3.2ms | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts` |
| 3.0% | 2.7ms | `/Users/Marky/Desktop/$/rossa/src/schema/types.ts` |
| 1.9% | 1.7ms | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs` |
| 1.9% | 1.7ms | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 1.4% | 1.3ms | `/Users/Marky/Desktop/$/rossa/src/router/router.main.ts` |
