# CPU Profile

| Duration | Samples | Interval | Functions |
|----------|---------|----------|----------|
| 115.3ms | 52 | 1.0ms | 137 |

**Top 10:** `fixedBase64` 16.6%, `internal:streams/duplexpair` 13.3%, `anonymous` 10.4%, `ctx` 6.3%, `releaseLock` 3.8%, `(anonymous)` 3.2%, `async readBounded` 3.2%, `asyncFunctionDrive` 2.2%, `handle` 2.1%, `some` 2.1%

## Hot Functions (Self Time)

| Self% | Self | Total% | Total | Function | Location |
|------:|-----:|-------:|------:|----------|----------|
| 16.6% | 19.1ms | 16.6% | 19.1ms | `fixedBase64` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/regexes.js` |
| 13.3% | 15.3ms | 13.3% | 15.3ms | `internal:streams/duplexpair` | `internal:streams/duplexpair:4` |
| 10.4% | 12.0ms | 77.7% | 89.7ms | `anonymous` | `[native code]` |
| 6.3% | 7.2ms | 6.3% | 7.2ms | `ctx` | `/Users/Marky/Desktop/$/rossa/src/http/ctx/ctx.http.ts:37` |
| 3.8% | 4.4ms | 3.8% | 4.4ms | `releaseLock` | `[native code]` |
| 3.2% | 3.7ms | 3.2% | 3.7ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 3.2% | 3.7ms | 3.2% | 3.7ms | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:31` |
| 2.2% | 2.5ms | 2.2% | 2.5ms | `asyncFunctionDrive` | `[native code]` |
| 2.1% | 2.4ms | 2.1% | 2.4ms | `handle` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts:52` |
| 2.1% | 2.4ms | 3.3% | 3.9ms | `some` | `[native code]` |
| 2.0% | 2.4ms | 2.0% | 2.4ms | `safeParse` | `/Users/Marky/Desktop/$/rossa/src/schema/types.ts` |
| 2.0% | 2.3ms | 2.0% | 2.3ms | `res` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:329` |
| 1.7% | 1.9ms | 44.9% | 51.8ms | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:286` |
| 1.3% | 1.5ms | 42.3% | 48.8ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:26` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `Headers` | `[native code]` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `init` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:54` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:378` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts` |
| 1.2% | 1.4ms | 2.4% | 2.7ms | `match` | `/Users/Marky/Desktop/$/rossa/src/router/router.main.ts:408` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `map` | `[native code]` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js` |
| 1.2% | 1.3ms | 1.2% | 1.3ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` |
| 1.2% | 1.3ms | 1.2% | 1.3ms | `Response` | `[native code]` |
| 1.1% | 1.3ms | 19.6% | 22.7ms | `async processRouter` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:210` |
| 1.1% | 1.3ms | 1.1% | 1.3ms | `match` | `[native code]` |
| 1.1% | 1.3ms | 1.1% | 1.3ms | `decode` | `[native code]` |
| 1.1% | 1.3ms | 1.1% | 1.3ms | `Schema` | `/Users/Marky/Desktop/$/rossa/src/schema/types.ts:125` |
| 1.1% | 1.3ms | 1.1% | 1.3ms | `read` | `[native code]` |
| 1.1% | 1.3ms | 1.1% | 1.3ms | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:5535` |
| 1.1% | 1.2ms | 1.1% | 1.2ms | `ZodURL` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:95` |
| 1.1% | 1.2ms | 1.1% | 1.2ms | `TextDecoder` | `[native code]` |
| 1.0% | 1.2ms | 1.0% | 1.2ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts` |
| 1.0% | 1.2ms | 1.0% | 1.2ms | `putProp` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:133` |
| 1.0% | 1.2ms | 1.0% | 1.2ms | `async runGlobalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts` |
| 1.0% | 1.1ms | 5.6% | 6.5ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:110` |
| 1.0% | 1.1ms | 1.0% | 1.1ms | `cwd` | `[native code]` |
| 0.9% | 1.1ms | 0.9% | 1.1ms | `isJsonMediaType` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:25` |
| 0.9% | 1.0ms | 2.1% | 2.5ms | `(module)` | `/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts:1` |
| 0.9% | 1.0ms | 13.0% | 15.0ms | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:50` |
| 0.9% | 1.0ms | 0.9% | 1.0ms | `error` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/locales/en.js:13` |

## Call Tree (Total Time)

| Total% | Total | Self% | Self | Function | Location |
|-------:|------:|------:|-----:|----------|----------|
| 77.7% | 89.7ms | 10.4% | 12.0ms | `anonymous` | `[native code]` |
| 56.2% | 64.9ms | 0.0% | 0us | `async runGlobalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` |
| 50.3% | 58.0ms | 0.0% | 0us | `async interceptor` | `/Users/Marky/Desktop/$/rossa/src/guard/@/base.guard.ts:83` |
| 44.9% | 51.8ms | 1.7% | 1.9ms | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:286` |
| 43.4% | 50.1ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` |
| 42.3% | 48.8ms | 1.3% | 1.5ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:26` |
| 27.5% | 31.7ms | 0.0% | 0us | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:43` |
| 27.5% | 31.7ms | 0.0% | 0us | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:40` |
| 19.6% | 22.7ms | 1.1% | 1.3ms | `async processRouter` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:210` |
| 17.4% | 20.1ms | 0.0% | 0us | `async pipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:158` |
| 16.6% | 19.1ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/regexes.js:139` |
| 16.6% | 19.1ms | 16.6% | 19.1ms | `fixedBase64` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/regexes.js` |
| 16.2% | 18.7ms | 0.0% | 0us | `async pipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:156` |
| 15.3% | 17.7ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:46` |
| 13.3% | 15.3ms | 13.3% | 15.3ms | `internal:streams/duplexpair` | `internal:streams/duplexpair:4` |
| 13.3% | 15.3ms | 0.0% | 0us | `node:stream` | `node:stream:2` |
| 13.3% | 15.3ms | 0.0% | 0us | `internal:stream` | `internal:stream:48` |
| 13.3% | 15.3ms | 0.0% | 0us | `node:zlib` | `node:zlib:2` |
| 13.0% | 15.0ms | 0.9% | 1.0ms | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:50` |
| 12.8% | 14.7ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:149` |
| 11.4% | 13.2ms | 0.0% | 0us | `async runLocalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` |
| 10.8% | 12.5ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs:8` |
| 6.8% | 7.9ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` |
| 6.6% | 7.7ms | 0.0% | 0us | `init` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:65` |
| 6.3% | 7.2ms | 0.0% | 0us | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:277` |
| 6.3% | 7.2ms | 6.3% | 7.2ms | `ctx` | `/Users/Marky/Desktop/$/rossa/src/http/ctx/ctx.http.ts:37` |
| 5.7% | 6.5ms | 0.0% | 0us | `internal:streams/transform` | `internal:streams/transform:2` |
| 5.7% | 6.5ms | 0.0% | 0us | `internal:streams/duplex` | `internal:streams/duplex:2` |
| 5.7% | 6.5ms | 0.0% | 0us | `internal:streams/lazy_transform` | `internal:streams/lazy_transform:2` |
| 5.7% | 6.5ms | 0.0% | 0us | `node:crypto` | `node:crypto:2` |
| 5.6% | 6.5ms | 1.0% | 1.1ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:110` |
| 5.6% | 6.4ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:127` |
| 4.6% | 5.3ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:201` |
| 3.8% | 4.4ms | 0.0% | 0us | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:49` |
| 3.8% | 4.4ms | 3.8% | 4.4ms | `releaseLock` | `[native code]` |
| 3.4% | 3.9ms | 0.0% | 0us | `node:path` | `node:path:2` |
| 3.4% | 3.9ms | 0.0% | 0us | `internal:validators` | `internal:validators:2` |
| 3.3% | 3.9ms | 2.1% | 2.4ms | `some` | `[native code]` |
| 3.3% | 3.8ms | 0.0% | 0us | `internal:streams/legacy` | `internal:streams/legacy:2` |
| 3.2% | 3.7ms | 3.2% | 3.7ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 3.2% | 3.7ms | 0.0% | 0us | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:58` |
| 3.2% | 3.7ms | 3.2% | 3.7ms | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:31` |
| 3.2% | 3.7ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:121` |
| 3.1% | 3.5ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:124` |
| 3.1% | 3.5ms | 0.0% | 0us | `async conforms` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:64` |
| 3.1% | 3.5ms | 0.0% | 0us | `async conforms` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:74` |
| 2.4% | 2.7ms | 1.2% | 1.4ms | `match` | `/Users/Marky/Desktop/$/rossa/src/router/router.main.ts:408` |
| 2.4% | 2.7ms | 0.0% | 0us | `async processRouter` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:188` |
| 2.3% | 2.7ms | 0.0% | 0us | `async processRouter` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:180` |
| 2.2% | 2.6ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:122` |
| 2.2% | 2.5ms | 2.2% | 2.5ms | `asyncFunctionDrive` | `[native code]` |
| 2.1% | 2.5ms | 0.9% | 1.0ms | `(module)` | `/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts:1` |
| 2.1% | 2.4ms | 0.0% | 0us | `_assemble` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:509` |
| 2.1% | 2.4ms | 2.1% | 2.4ms | `handle` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts:52` |
| 2.0% | 2.4ms | 2.0% | 2.4ms | `safeParse` | `/Users/Marky/Desktop/$/rossa/src/schema/types.ts` |
| 2.0% | 2.3ms | 0.0% | 0us | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:278` |
| 2.0% | 2.3ms | 2.0% | 2.3ms | `res` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:329` |
| 1.9% | 2.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7879` |
| 1.9% | 2.2ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6282` |
| 1.3% | 1.5ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7446` |
| 1.3% | 1.5ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7881` |
| 1.3% | 1.5ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7481` |
| 1.2% | 1.4ms | 0.0% | 0us | `_assemble` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:519` |
| 1.2% | 1.4ms | 0.0% | 0us | `_buildHeaders` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:500` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `Headers` | `[native code]` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `init` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:54` |
| 1.2% | 1.4ms | 0.0% | 0us | `ZodEnum` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 1.2% | 1.4ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:243` |
| 1.2% | 1.4ms | 0.0% | 0us | `_enum` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1139` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:378` |
| 1.2% | 1.4ms | 0.0% | 0us | `bun:sql` | `bun:sql:7` |
| 1.2% | 1.4ms | 0.0% | 0us | `internal:sql/postgres` | `internal:sql/postgres:9` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts` |
| 1.2% | 1.4ms | 0.0% | 0us | `_enum` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1138` |
| 1.2% | 1.4ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:726` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `map` | `[native code]` |
| 1.2% | 1.4ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:851` |
| 1.2% | 1.4ms | 0.0% | 0us | `get value` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:41` |
| 1.2% | 1.4ms | 0.0% | 0us | `ZodObject` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 1.2% | 1.4ms | 1.2% | 1.4ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js` |
| 1.2% | 1.4ms | 0.0% | 0us | `object` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:906` |
| 1.2% | 1.4ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:125` |
| 1.2% | 1.4ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1196` |
| 1.2% | 1.3ms | 0.0% | 0us | `optional` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:58` |
| 1.2% | 1.3ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1236` |
| 1.2% | 1.3ms | 0.0% | 0us | `optional` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1242` |
| 1.2% | 1.3ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:1110` |
| 1.2% | 1.3ms | 1.2% | 1.3ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` |
| 1.2% | 1.3ms | 0.0% | 0us | `ZodOptional` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 1.2% | 1.3ms | 0.0% | 0us | `bound optional` | `[native code]` |
| 1.2% | 1.3ms | 0.0% | 0us | `_assemble` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:530` |
| 1.2% | 1.3ms | 1.2% | 1.3ms | `Response` | `[native code]` |
| 1.1% | 1.3ms | 1.1% | 1.3ms | `match` | `[native code]` |
| 1.1% | 1.3ms | 1.1% | 1.3ms | `decode` | `[native code]` |
| 1.1% | 1.3ms | 0.0% | 0us | `boolean` | `/Users/Marky/Desktop/$/rossa/src/schema/z.ts:17` |
| 1.1% | 1.3ms | 1.1% | 1.3ms | `Schema` | `/Users/Marky/Desktop/$/rossa/src/schema/types.ts:125` |
| 1.1% | 1.3ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:9` |
| 1.1% | 1.3ms | 0.0% | 0us | `BooleanSchema` | `/Users/Marky/Desktop/$/rossa/src/schema/primitives.ts:232` |
| 1.1% | 1.3ms | 0.0% | 0us | `async readBounded` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:39` |
| 1.1% | 1.3ms | 1.1% | 1.3ms | `read` | `[native code]` |
| 1.1% | 1.3ms | 1.1% | 1.3ms | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:5535` |
| 1.1% | 1.2ms | 0.0% | 0us | `url` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:260` |
| 1.1% | 1.2ms | 0.0% | 0us | `bound url` | `[native code]` |
| 1.1% | 1.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/auth-UMQCo-ad.mjs:24` |
| 1.1% | 1.2ms | 0.0% | 0us | `_url` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:83` |
| 1.1% | 1.2ms | 1.1% | 1.2ms | `ZodURL` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:95` |
| 1.1% | 1.2ms | 1.1% | 1.2ms | `TextDecoder` | `[native code]` |
| 1.0% | 1.2ms | 1.0% | 1.2ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts` |
| 1.0% | 1.2ms | 1.0% | 1.2ms | `putProp` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:133` |
| 1.0% | 1.2ms | 0.0% | 0us | `bound extend` | `[native code]` |
| 1.0% | 1.2ms | 0.0% | 0us | `mirrorShape` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:153` |
| 1.0% | 1.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:362` |
| 1.0% | 1.2ms | 0.0% | 0us | `extend` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:464` |
| 1.0% | 1.2ms | 0.0% | 0us | `extended` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:469` |
| 1.0% | 1.2ms | 0.0% | 0us | `internal:streams/readable` | `internal:streams/readable:2` |
| 1.0% | 1.2ms | 0.0% | 0us | `internal:streams/add-abort-signal` | `internal:streams/add-abort-signal:2` |
| 1.0% | 1.2ms | 1.0% | 1.2ms | `async runGlobalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts` |
| 1.0% | 1.1ms | 0.0% | 0us | `_validate` | `/Users/Marky/Desktop/$/rossa/src/schema/primitives.ts:121` |
| 1.0% | 1.1ms | 0.0% | 0us | `_validate` | `/Users/Marky/Desktop/$/rossa/src/schema/object.ts:170` |
| 1.0% | 1.1ms | 0.0% | 0us | `safeParse` | `/Users/Marky/Desktop/$/rossa/src/schema/types.ts:253` |
| 1.0% | 1.1ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:2067` |
| 1.0% | 1.1ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:3951` |
| 1.0% | 1.1ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:27` |
| 1.0% | 1.1ms | 1.0% | 1.1ms | `cwd` | `[native code]` |
| 1.0% | 1.1ms | 0.0% | 0us | `get getClientRoot` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:126` |
| 1.0% | 1.1ms | 0.0% | 0us | `Rossa` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:110` |
| 0.9% | 1.1ms | 0.9% | 1.1ms | `isJsonMediaType` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:25` |
| 0.9% | 1.1ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:115` |
| 0.9% | 1.1ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:4003` |
| 0.9% | 1.0ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1422` |
| 0.9% | 1.0ms | 0.0% | 0us | `en_default` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/locales/en.js:123` |
| 0.9% | 1.0ms | 0.0% | 0us | `ZodLazy` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 0.9% | 1.0ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:106` |
| 0.9% | 1.0ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:20` |
| 0.9% | 1.0ms | 0.9% | 1.0ms | `error` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/locales/en.js:13` |
| 0.9% | 1.0ms | 0.0% | 0us | `lazy` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1427` |
| 0.9% | 1.0ms | 0.0% | 0us | `_ensureDefaultLocale` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:12` |

## Function Details

### `fixedBase64`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/regexes.js` | Self: 16.6% (19.1ms) | Total: 16.6% (19.1ms) | Samples: 1

**Called by:**
- `(module)` (1)

### `internal:streams/duplexpair`
`internal:streams/duplexpair:4` | Self: 13.3% (15.3ms) | Total: 13.3% (15.3ms) | Samples: 1

**Called by:**
- `anonymous` (1)

### `anonymous`
`[native code]` | Self: 10.4% (12.0ms) | Total: 77.7% (89.7ms) | Samples: 5

**Called by:**
- `node:crypto` (3)
- `internal:streams/lazy_transform` (3)
- `internal:streams/duplex` (3)
- `internal:streams/transform` (3)
- `bun:sql` (1)
- `internal:validators` (1)
- `internal:streams/readable` (1)
- `internal:stream` (1)
- `internal:streams/add-abort-signal` (1)
- `internal:streams/legacy` (1)
- `node:path` (1)
- `internal:sql/postgres` (1)
- `node:stream` (1)
- `node:zlib` (1)

**Calls:**
- `internal:streams/duplex` (3)
- `internal:streams/transform` (3)
- `internal:streams/lazy_transform` (3)
- `internal:streams/duplexpair` (1)
- `internal:streams/legacy` (1)
- `internal:sql/postgres` (1)
- `internal:validators` (1)
- `internal:streams/readable` (1)
- `internal:stream` (1)
- `internal:streams/add-abort-signal` (1)
- `node:stream` (1)

### `ctx`
`/Users/Marky/Desktop/$/rossa/src/http/ctx/ctx.http.ts:37` | Self: 6.3% (7.2ms) | Total: 6.3% (7.2ms) | Samples: 1

**Called by:**
- `async test` (1)

### `releaseLock`
`[native code]` | Self: 3.8% (4.4ms) | Total: 3.8% (4.4ms) | Samples: 2

**Called by:**
- `async readBounded` (2)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` | Self: 3.2% (3.7ms) | Total: 3.2% (3.7ms) | Samples: 3

**Called by:**
- `(anonymous)` (3)

### `async readBounded`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:31` | Self: 3.2% (3.7ms) | Total: 3.2% (3.7ms) | Samples: 2

**Called by:**
- `async readBounded` (2)

### `asyncFunctionDrive`
`[native code]` | Self: 2.2% (2.5ms) | Total: 2.2% (2.5ms) | Samples: 2

**Called by:**
- `async pipeline` (1)
- `async (anonymous)` (1)

### `handle`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts:52` | Self: 2.1% (2.4ms) | Total: 2.1% (2.4ms) | Samples: 1

**Called by:**
- `_assemble` (1)

### `some`
`[native code]` | Self: 2.1% (2.4ms) | Total: 3.3% (3.9ms) | Samples: 2

**Called by:**
- `async processRouter` (2)
- `_validate` (1)

**Calls:**
- `(anonymous)` (1)

### `safeParse`
`/Users/Marky/Desktop/$/rossa/src/schema/types.ts` | Self: 2.0% (2.4ms) | Total: 2.0% (2.4ms) | Samples: 2

**Called by:**
- `async conforms` (2)

### `res`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:329` | Self: 2.0% (2.3ms) | Total: 2.0% (2.3ms) | Samples: 2

**Called by:**
- `async test` (2)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:286` | Self: 1.7% (1.9ms) | Total: 44.9% (51.8ms) | Samples: 1

**Called by:**
- `async one` (18)
- `async test` (14)

**Calls:**
- `async test` (14)
- `async pipeline` (14)
- `async test` (2)
- `async test` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:26` | Self: 1.3% (1.5ms) | Total: 42.3% (48.8ms) | Samples: 1

**Called by:**
- `async interceptor` (33)

**Calls:**
- `async runGlobalPipeline` (32)

### `Headers`
`[native code]` | Self: 1.2% (1.4ms) | Total: 1.2% (1.4ms) | Samples: 1

**Called by:**
- `_buildHeaders` (1)

### `init`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:54` | Self: 1.2% (1.4ms) | Total: 1.2% (1.4ms) | Samples: 1

**Called by:**
- `ZodEnum` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:378` | Self: 1.2% (1.4ms) | Total: 1.2% (1.4ms) | Samples: 1

**Called by:**
- `some` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts` | Self: 1.2% (1.4ms) | Total: 1.2% (1.4ms) | Samples: 1

**Called by:**
- `async interceptor` (1)

### `match`
`/Users/Marky/Desktop/$/rossa/src/router/router.main.ts:408` | Self: 1.2% (1.4ms) | Total: 2.4% (2.7ms) | Samples: 1

**Called by:**
- `async processRouter` (2)

**Calls:**
- `match` (1)

### `map`
`[native code]` | Self: 1.2% (1.4ms) | Total: 1.2% (1.4ms) | Samples: 1

**Called by:**
- `_enum` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js` | Self: 1.2% (1.4ms) | Total: 1.2% (1.4ms) | Samples: 1

**Called by:**
- `get value` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` | Self: 1.2% (1.3ms) | Total: 1.2% (1.3ms) | Samples: 1

**Called by:**
- `init` (1)

### `Response`
`[native code]` | Self: 1.2% (1.3ms) | Total: 1.2% (1.3ms) | Samples: 1

**Called by:**
- `_assemble` (1)

### `async processRouter`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:210` | Self: 1.1% (1.3ms) | Total: 19.6% (22.7ms) | Samples: 1

**Called by:**
- `async (anonymous)` (10)
- `async processRouter` (5)

**Calls:**
- `async processRouter` (5)
- `async runLocalPipeline` (5)
- `async processRouter` (2)
- `async processRouter` (2)

### `match`
`[native code]` | Self: 1.1% (1.3ms) | Total: 1.1% (1.3ms) | Samples: 1

**Called by:**
- `match` (1)

### `decode`
`[native code]` | Self: 1.1% (1.3ms) | Total: 1.1% (1.3ms) | Samples: 1

**Called by:**
- `async (anonymous)` (1)

### `Schema`
`/Users/Marky/Desktop/$/rossa/src/schema/types.ts:125` | Self: 1.1% (1.3ms) | Total: 1.1% (1.3ms) | Samples: 1

**Called by:**
- `BooleanSchema` (1)

### `read`
`[native code]` | Self: 1.1% (1.3ms) | Total: 1.1% (1.3ms) | Samples: 1

**Called by:**
- `async readBounded` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:5535` | Self: 1.1% (1.3ms) | Total: 1.1% (1.3ms) | Samples: 1

### `ZodURL`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:95` | Self: 1.1% (1.2ms) | Total: 1.1% (1.2ms) | Samples: 1

**Called by:**
- `_url` (1)

### `TextDecoder`
`[native code]` | Self: 1.1% (1.2ms) | Total: 1.1% (1.2ms) | Samples: 1

**Called by:**
- `async (anonymous)` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts` | Self: 1.0% (1.2ms) | Total: 1.0% (1.2ms) | Samples: 1

**Called by:**
- `async interceptor` (1)

### `putProp`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:133` | Self: 1.0% (1.2ms) | Total: 1.0% (1.2ms) | Samples: 1

**Called by:**
- `mirrorShape` (1)

### `async runGlobalPipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts` | Self: 1.0% (1.2ms) | Total: 1.0% (1.2ms) | Samples: 1

**Called by:**
- `async pipeline` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:110` | Self: 1.0% (1.1ms) | Total: 5.6% (6.5ms) | Samples: 1

**Called by:**
- `async (anonymous)` (3)

**Calls:**
- `async runLocalPipeline` (3)

### `cwd`
`[native code]` | Self: 1.0% (1.1ms) | Total: 1.0% (1.1ms) | Samples: 1

**Called by:**
- `get getClientRoot` (1)

### `isJsonMediaType`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:25` | Self: 0.9% (1.1ms) | Total: 0.9% (1.1ms) | Samples: 1

**Called by:**
- `async (anonymous)` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts:1` | Self: 0.9% (1.0ms) | Total: 2.1% (2.5ms) | Samples: 1

**Calls:**
- `bun:sql` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:50` | Self: 0.9% (1.0ms) | Total: 13.0% (15.0ms) | Samples: 1

**Calls:**
- `async one` (9)

### `error`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/locales/en.js:13` | Self: 0.9% (1.0ms) | Total: 0.9% (1.0ms) | Samples: 1

**Called by:**
- `en_default` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:4003` | Self: 0.0% (0us) | Total: 0.9% (1.1ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `async processRouter`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:180` | Self: 0.0% (0us) | Total: 2.3% (2.7ms) | Samples: 0

**Called by:**
- `async processRouter` (2)

**Calls:**
- `some` (2)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7481` | Self: 0.0% (0us) | Total: 1.3% (1.5ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:127` | Self: 0.0% (0us) | Total: 5.6% (6.4ms) | Samples: 0

**Called by:**
- `async interceptor` (4)

**Calls:**
- `async (anonymous)` (3)
- `asyncFunctionDrive` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:1110` | Self: 0.0% (0us) | Total: 1.2% (1.3ms) | Samples: 0

**Calls:**
- `bound optional` (1)

### `async interceptor`
`/Users/Marky/Desktop/$/rossa/src/guard/@/base.guard.ts:83` | Self: 0.0% (0us) | Total: 50.3% (58.0ms) | Samples: 0

**Called by:**
- `async (anonymous)` (34)
- `async (anonymous)` (5)

**Calls:**
- `async (anonymous)` (33)
- `async (anonymous)` (4)
- `async (anonymous)` (1)
- `async (anonymous)` (1)

### `internal:streams/add-abort-signal`
`internal:streams/add-abort-signal:2` | Self: 0.0% (0us) | Total: 1.0% (1.2ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:125` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Calls:**
- `object` (1)

### `object`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:906` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `ZodObject` (1)

### `get getClientRoot`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:126` | Self: 0.0% (0us) | Total: 1.0% (1.1ms) | Samples: 0

**Called by:**
- `Rossa` (1)

**Calls:**
- `cwd` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:2067` | Self: 0.0% (0us) | Total: 1.0% (1.1ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `ZodEnum`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `_enum` (1)

**Calls:**
- `init` (1)

### `mirrorShape`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:153` | Self: 0.0% (0us) | Total: 1.0% (1.2ms) | Samples: 0

**Called by:**
- `extended` (1)

**Calls:**
- `putProp` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1236` | Self: 0.0% (0us) | Total: 1.2% (1.3ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `en_default`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/locales/en.js:123` | Self: 0.0% (0us) | Total: 0.9% (1.0ms) | Samples: 0

**Called by:**
- `_ensureDefaultLocale` (1)

**Calls:**
- `error` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1422` | Self: 0.0% (0us) | Total: 0.9% (1.0ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `optional`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:58` | Self: 0.0% (0us) | Total: 1.2% (1.3ms) | Samples: 0

**Called by:**
- `bound optional` (1)

**Calls:**
- `optional` (1)

### `_assemble`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:509` | Self: 0.0% (0us) | Total: 2.1% (2.4ms) | Samples: 0

**Called by:**
- `async (anonymous)` (1)

**Calls:**
- `handle` (1)

### `node:zlib`
`node:zlib:2` | Self: 0.0% (0us) | Total: 13.3% (15.3ms) | Samples: 0

**Calls:**
- `anonymous` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7446` | Self: 0.0% (0us) | Total: 1.3% (1.5ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `init`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:65` | Self: 0.0% (0us) | Total: 6.6% (7.7ms) | Samples: 0

**Called by:**
- `ZodOptional` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `ZodObject` (1)
- `ZodLazy` (1)
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)

### `async readBounded`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:49` | Self: 0.0% (0us) | Total: 3.8% (4.4ms) | Samples: 0

**Calls:**
- `releaseLock` (2)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/regexes.js:139` | Self: 0.0% (0us) | Total: 16.6% (19.1ms) | Samples: 0

**Calls:**
- `fixedBase64` (1)

### `BooleanSchema`
`/Users/Marky/Desktop/$/rossa/src/schema/primitives.ts:232` | Self: 0.0% (0us) | Total: 1.1% (1.3ms) | Samples: 0

**Called by:**
- `boolean` (1)

**Calls:**
- `Schema` (1)

### `_enum`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1139` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `ZodEnum` (1)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:278` | Self: 0.0% (0us) | Total: 2.0% (2.3ms) | Samples: 0

**Called by:**
- `async test` (2)

**Calls:**
- `res` (2)

### `internal:streams/readable`
`internal:streams/readable:2` | Self: 0.0% (0us) | Total: 1.0% (1.2ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `node:crypto`
`node:crypto:2` | Self: 0.0% (0us) | Total: 5.7% (6.5ms) | Samples: 0

**Calls:**
- `anonymous` (3)

### `bun:sql`
`bun:sql:7` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `anonymous` (1)

### `async readBounded`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:58` | Self: 0.0% (0us) | Total: 3.2% (3.7ms) | Samples: 0

**Called by:**
- `async (anonymous)` (2)

**Calls:**
- `async readBounded` (2)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7879` | Self: 0.0% (0us) | Total: 1.9% (2.2ms) | Samples: 0

**Calls:**
- `(anonymous)` (2)

### `internal:streams/lazy_transform`
`internal:streams/lazy_transform:2` | Self: 0.0% (0us) | Total: 5.7% (6.5ms) | Samples: 0

**Called by:**
- `anonymous` (3)

**Calls:**
- `anonymous` (3)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:362` | Self: 0.0% (0us) | Total: 1.0% (1.2ms) | Samples: 0

**Calls:**
- `bound extend` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:106` | Self: 0.0% (0us) | Total: 0.9% (1.0ms) | Samples: 0

**Calls:**
- `lazy` (1)

### `async pipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:158` | Self: 0.0% (0us) | Total: 17.4% (20.1ms) | Samples: 0

**Called by:**
- `async test` (14)

**Calls:**
- `async pipeline` (13)
- `asyncFunctionDrive` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:124` | Self: 0.0% (0us) | Total: 3.1% (3.5ms) | Samples: 0

**Calls:**
- `async conforms` (3)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:20` | Self: 0.0% (0us) | Total: 0.9% (1.0ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `_ensureDefaultLocale` (1)

### `_assemble`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:519` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `async (anonymous)` (1)

**Calls:**
- `_buildHeaders` (1)

### `node:stream`
`node:stream:2` | Self: 0.0% (0us) | Total: 13.3% (15.3ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `boolean`
`/Users/Marky/Desktop/$/rossa/src/schema/z.ts:17` | Self: 0.0% (0us) | Total: 1.1% (1.3ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `BooleanSchema` (1)

### `bound extend`
`[native code]` | Self: 0.0% (0us) | Total: 1.0% (1.2ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `extend` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:122` | Self: 0.0% (0us) | Total: 2.2% (2.6ms) | Samples: 0

**Calls:**
- `decode` (1)
- `TextDecoder` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:46` | Self: 0.0% (0us) | Total: 15.3% (17.7ms) | Samples: 0

**Calls:**
- `async one` (9)

### `_url`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:83` | Self: 0.0% (0us) | Total: 1.1% (1.2ms) | Samples: 0

**Called by:**
- `url` (1)

**Calls:**
- `ZodURL` (1)

### `_buildHeaders`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:500` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `_assemble` (1)

**Calls:**
- `Headers` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:3951` | Self: 0.0% (0us) | Total: 1.0% (1.1ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `async conforms`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:74` | Self: 0.0% (0us) | Total: 3.1% (3.5ms) | Samples: 0

**Called by:**
- `async (anonymous)` (3)

**Calls:**
- `async conforms` (3)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7881` | Self: 0.0% (0us) | Total: 1.3% (1.5ms) | Samples: 0

**Calls:**
- `(anonymous)` (1)

### `extend`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:464` | Self: 0.0% (0us) | Total: 1.0% (1.2ms) | Samples: 0

**Called by:**
- `bound extend` (1)

**Calls:**
- `extended` (1)

### `_ensureDefaultLocale`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:12` | Self: 0.0% (0us) | Total: 0.9% (1.0ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `en_default` (1)

### `async conforms`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:64` | Self: 0.0% (0us) | Total: 3.1% (3.5ms) | Samples: 0

**Called by:**
- `async conforms` (3)

**Calls:**
- `safeParse` (2)
- `safeParse` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1196` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `get value` (1)

### `Rossa`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:110` | Self: 0.0% (0us) | Total: 1.0% (1.1ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `get getClientRoot` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` | Self: 0.0% (0us) | Total: 6.8% (7.9ms) | Samples: 0

**Called by:**
- `async runLocalPipeline` (5)

**Calls:**
- `async interceptor` (5)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:851` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:115` | Self: 0.0% (0us) | Total: 0.9% (1.1ms) | Samples: 0

**Calls:**
- `isJsonMediaType` (1)

### `bound optional`
`[native code]` | Self: 0.0% (0us) | Total: 1.2% (1.3ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `optional` (1)

### `ZodOptional`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 1.2% (1.3ms) | Samples: 0

**Called by:**
- `optional` (1)

**Calls:**
- `init` (1)

### `internal:validators`
`internal:validators:2` | Self: 0.0% (0us) | Total: 3.4% (3.9ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `async readBounded`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:39` | Self: 0.0% (0us) | Total: 1.1% (1.3ms) | Samples: 0

**Calls:**
- `read` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6282` | Self: 0.0% (0us) | Total: 1.9% (2.2ms) | Samples: 0

**Called by:**
- `(anonymous)` (2)

**Calls:**
- `(anonymous)` (2)

### `internal:streams/duplex`
`internal:streams/duplex:2` | Self: 0.0% (0us) | Total: 5.7% (6.5ms) | Samples: 0

**Called by:**
- `anonymous` (3)

**Calls:**
- `anonymous` (3)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:277` | Self: 0.0% (0us) | Total: 6.3% (7.2ms) | Samples: 0

**Called by:**
- `async test` (1)

**Calls:**
- `ctx` (1)

### `async one`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:40` | Self: 0.0% (0us) | Total: 27.5% (31.7ms) | Samples: 0

**Called by:**
- `async one` (18)

**Calls:**
- `async test` (18)

### `async pipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:156` | Self: 0.0% (0us) | Total: 16.2% (18.7ms) | Samples: 0

**Called by:**
- `async pipeline` (13)

**Calls:**
- `async runGlobalPipeline` (12)
- `async runGlobalPipeline` (1)

### `ZodObject`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `object` (1)

**Calls:**
- `init` (1)

### `async one`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:43` | Self: 0.0% (0us) | Total: 27.5% (31.7ms) | Samples: 0

**Called by:**
- `(module)` (9)
- `(module)` (9)

**Calls:**
- `async one` (18)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:201` | Self: 0.0% (0us) | Total: 4.6% (5.3ms) | Samples: 0

**Called by:**
- `async runLocalPipeline` (3)

**Calls:**
- `_assemble` (1)
- `_assemble` (1)
- `_assemble` (1)

### `url`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:260` | Self: 0.0% (0us) | Total: 1.1% (1.2ms) | Samples: 0

**Called by:**
- `bound url` (1)

**Calls:**
- `_url` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:27` | Self: 0.0% (0us) | Total: 1.0% (1.1ms) | Samples: 0

**Calls:**
- `Rossa` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:149` | Self: 0.0% (0us) | Total: 12.8% (14.7ms) | Samples: 0

**Called by:**
- `async runGlobalPipeline` (10)

**Calls:**
- `async processRouter` (10)

### `internal:streams/legacy`
`internal:streams/legacy:2` | Self: 0.0% (0us) | Total: 3.3% (3.8ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `node:path`
`node:path:2` | Self: 0.0% (0us) | Total: 3.4% (3.9ms) | Samples: 0

**Calls:**
- `anonymous` (1)

### `async processRouter`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:188` | Self: 0.0% (0us) | Total: 2.4% (2.7ms) | Samples: 0

**Called by:**
- `async processRouter` (2)

**Calls:**
- `match` (2)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:243` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Calls:**
- `_enum` (1)

### `internal:streams/transform`
`internal:streams/transform:2` | Self: 0.0% (0us) | Total: 5.7% (6.5ms) | Samples: 0

**Called by:**
- `anonymous` (3)

**Calls:**
- `anonymous` (3)

### `_validate`
`/Users/Marky/Desktop/$/rossa/src/schema/primitives.ts:121` | Self: 0.0% (0us) | Total: 1.0% (1.1ms) | Samples: 0

**Called by:**
- `_validate` (1)

**Calls:**
- `some` (1)

### `bound url`
`[native code]` | Self: 0.0% (0us) | Total: 1.1% (1.2ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `url` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/auth-UMQCo-ad.mjs:24` | Self: 0.0% (0us) | Total: 1.1% (1.2ms) | Samples: 0

**Calls:**
- `bound url` (1)

### `ZodLazy`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 0.9% (1.0ms) | Samples: 0

**Called by:**
- `lazy` (1)

**Calls:**
- `init` (1)

### `async runGlobalPipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` | Self: 0.0% (0us) | Total: 56.2% (64.9ms) | Samples: 0

**Called by:**
- `async (anonymous)` (32)
- `async pipeline` (12)

**Calls:**
- `async (anonymous)` (34)
- `async (anonymous)` (10)

### `_validate`
`/Users/Marky/Desktop/$/rossa/src/schema/object.ts:170` | Self: 0.0% (0us) | Total: 1.0% (1.1ms) | Samples: 0

**Called by:**
- `safeParse` (1)

**Calls:**
- `_validate` (1)

### `internal:sql/postgres`
`internal:sql/postgres:9` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `internal:stream`
`internal:stream:48` | Self: 0.0% (0us) | Total: 13.3% (15.3ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts:121` | Self: 0.0% (0us) | Total: 3.2% (3.7ms) | Samples: 0

**Calls:**
- `async readBounded` (2)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:726` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Calls:**
- `_enum` (1)

### `extended`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:469` | Self: 0.0% (0us) | Total: 1.0% (1.2ms) | Samples: 0

**Called by:**
- `extend` (1)

**Calls:**
- `mirrorShape` (1)

### `get value`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:41` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `safeParse`
`/Users/Marky/Desktop/$/rossa/src/schema/types.ts:253` | Self: 0.0% (0us) | Total: 1.0% (1.1ms) | Samples: 0

**Called by:**
- `async conforms` (1)

**Calls:**
- `_validate` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs:8` | Self: 0.0% (0us) | Total: 10.8% (12.5ms) | Samples: 0

**Called by:**
- `(anonymous)` (2)
- `(module)` (2)
- `(anonymous)` (1)
- `(module)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (3)
- `(anonymous)` (2)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:9` | Self: 0.0% (0us) | Total: 1.1% (1.3ms) | Samples: 0

**Calls:**
- `boolean` (1)

### `_enum`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1138` | Self: 0.0% (0us) | Total: 1.2% (1.4ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `map` (1)

### `_assemble`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:530` | Self: 0.0% (0us) | Total: 1.2% (1.3ms) | Samples: 0

**Called by:**
- `async (anonymous)` (1)

**Calls:**
- `Response` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` | Self: 0.0% (0us) | Total: 43.4% (50.1ms) | Samples: 0

**Called by:**
- `async runGlobalPipeline` (34)

**Calls:**
- `async interceptor` (34)

### `async runLocalPipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` | Self: 0.0% (0us) | Total: 11.4% (13.2ms) | Samples: 0

**Called by:**
- `async processRouter` (5)
- `async (anonymous)` (3)

**Calls:**
- `async (anonymous)` (5)
- `async (anonymous)` (3)

### `lazy`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1427` | Self: 0.0% (0us) | Total: 0.9% (1.0ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `ZodLazy` (1)

### `optional`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1242` | Self: 0.0% (0us) | Total: 1.2% (1.3ms) | Samples: 0

**Called by:**
- `optional` (1)

**Calls:**
- `ZodOptional` (1)

## Files

| Self% | Self | File |
|------:|-----:|------|
| 27.9% | 32.2ms | `[native code]` |
| 16.6% | 19.1ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/regexes.js` |
| 13.3% | 15.3ms | `internal:streams/duplexpair` |
| 6.5% | 7.5ms | `/Users/Marky/Desktop/$/rossa/src/guard/response-schema.guard.ts` |
| 6.3% | 7.2ms | `/Users/Marky/Desktop/$/rossa/src/http/ctx/ctx.http.ts` |
| 3.9% | 4.5ms | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts` |
| 3.3% | 3.8ms | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts` |
| 3.2% | 3.7ms | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 3.2% | 3.7ms | `/Users/Marky/Desktop/$/rossa/src/schema/types.ts` |
| 2.3% | 2.7ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js` |
| 2.2% | 2.6ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js` |
| 2.1% | 2.4ms | `/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts` |
| 2.0% | 2.3ms | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts` |
| 1.2% | 1.4ms | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts` |
| 1.2% | 1.4ms | `/Users/Marky/Desktop/$/rossa/src/router/router.main.ts` |
| 1.2% | 1.3ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` |
| 1.1% | 1.3ms | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs` |
| 0.9% | 1.0ms | `/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts` |
| 0.9% | 1.0ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/locales/en.js` |
