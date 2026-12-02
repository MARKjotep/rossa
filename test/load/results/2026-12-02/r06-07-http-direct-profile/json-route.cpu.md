# CPU Profile

| Duration | Samples | Interval | Functions |
|----------|---------|----------|----------|
| 136.2ms | 38 | 1.0ms | 106 |

**Top 10:** `Symbol` 45.3%, `anonymous` 20.8%, `req` 5.5%, `(anonymous)` 2.9%, `markBufferedResponse` 1.8%, `(anonymous)` 1.2%, `(anonymous)` 1.1%, `async runGlobalPipeline` 1.0%, `Response` 1.0%, `guard` 1.0%

## Hot Functions (Self Time)

| Self% | Self | Total% | Total | Function | Location |
|------:|-----:|-------:|------:|----------|----------|
| 45.3% | 61.7ms | 45.3% | 61.7ms | `Symbol` | `[native code]` |
| 20.8% | 28.3ms | 43.7% | 59.6ms | `anonymous` | `[native code]` |
| 5.5% | 7.5ms | 5.5% | 7.5ms | `req` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:75` |
| 2.9% | 3.9ms | 2.9% | 3.9ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 1.8% | 2.5ms | 1.8% | 2.5ms | `markBufferedResponse` | `/Users/Marky/Desktop/$/rossa/src/core/lifecycle.ts:14` |
| 1.2% | 1.6ms | 1.2% | 1.6ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:1` |
| 1.1% | 1.5ms | 1.1% | 1.5ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts` |
| 1.0% | 1.4ms | 34.9% | 47.6ms | `async runGlobalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` |
| 1.0% | 1.4ms | 1.0% | 1.4ms | `Response` | `[native code]` |
| 1.0% | 1.4ms | 1.0% | 1.4ms | `guard` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/memoizer.js` |
| 1.0% | 1.4ms | 1.0% | 1.4ms | `__exportAll` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs` |
| 1.0% | 1.3ms | 1.0% | 1.3ms | `extended` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:470` |
| 1.0% | 1.3ms | 1.0% | 1.3ms | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:119` |
| 0.9% | 1.3ms | 3.8% | 5.3ms | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:278` |
| 0.9% | 1.3ms | 0.9% | 1.3ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:586` |
| 0.9% | 1.3ms | 0.9% | 1.3ms | `encode` | `[native code]` |
| 0.9% | 1.2ms | 0.9% | 1.2ms | `set` | `[native code]` |
| 0.9% | 1.2ms | 0.9% | 1.2ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` |
| 0.9% | 1.2ms | 0.9% | 1.2ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js` |
| 0.9% | 1.2ms | 0.9% | 1.2ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1017` |
| 0.8% | 1.2ms | 0.8% | 1.2ms | `negotiate` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts` |
| 0.8% | 1.1ms | 0.8% | 1.1ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:378` |
| 0.8% | 1.1ms | 2.6% | 3.5ms | `(module)` | `/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts:1` |
| 0.8% | 1.1ms | 0.8% | 1.1ms | `get query` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:308` |
| 0.8% | 1.1ms | 20.2% | 27.5ms | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:43` |
| 0.8% | 1.0ms | 26.5% | 36.1ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` |
| 0.8% | 1.0ms | 0.8% | 1.0ms | `Uint32Array` | `[native code]` |
| 0.7% | 1.0ms | 2.0% | 2.7ms | `res` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:320` |
| 0.7% | 1.0ms | 0.7% | 1.0ms | `stringify` | `[native code]` |
| 0.7% | 1.0ms | 0.7% | 1.0ms | `URL` | `[native code]` |

## Call Tree (Total Time)

| Total% | Total | Self% | Self | Function | Location |
|-------:|------:|------:|-----:|----------|----------|
| 45.3% | 61.7ms | 45.3% | 61.7ms | `Symbol` | `[native code]` |
| 45.3% | 61.7ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:374` |
| 45.3% | 61.7ms | 0.0% | 0us | `$constructor` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:111` |
| 43.7% | 59.6ms | 20.8% | 28.3ms | `anonymous` | `[native code]` |
| 34.9% | 47.6ms | 1.0% | 1.4ms | `async runGlobalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` |
| 28.6% | 39.0ms | 0.0% | 0us | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:286` |
| 26.5% | 36.1ms | 0.8% | 1.0ms | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` |
| 25.7% | 35.0ms | 0.0% | 0us | `async interceptor` | `/Users/Marky/Desktop/$/rossa/src/guard/@/base.guard.ts:83` |
| 25.7% | 35.0ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:26` |
| 20.2% | 27.5ms | 0.8% | 1.1ms | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:43` |
| 19.4% | 26.4ms | 0.0% | 0us | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:40` |
| 13.7% | 18.7ms | 0.0% | 0us | `async processRouter` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:210` |
| 11.2% | 15.2ms | 0.0% | 0us | `node:zlib` | `node:zlib:2` |
| 10.9% | 14.9ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:46` |
| 10.9% | 14.9ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs:8` |
| 9.2% | 12.6ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:50` |
| 9.2% | 12.5ms | 0.0% | 0us | `async pipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:158` |
| 9.2% | 12.5ms | 0.0% | 0us | `async pipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:156` |
| 7.3% | 9.9ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:149` |
| 6.7% | 9.1ms | 0.0% | 0us | `init` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:65` |
| 6.4% | 8.7ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:201` |
| 6.4% | 8.7ms | 0.0% | 0us | `async runLocalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` |
| 6.3% | 8.6ms | 0.0% | 0us | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:280` |
| 5.5% | 7.5ms | 5.5% | 7.5ms | `req` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:75` |
| 4.9% | 6.7ms | 0.0% | 0us | `internal:streams/transform` | `internal:streams/transform:2` |
| 4.9% | 6.7ms | 0.0% | 0us | `internal:streams/lazy_transform` | `internal:streams/lazy_transform:2` |
| 4.9% | 6.7ms | 0.0% | 0us | `node:crypto` | `node:crypto:2` |
| 4.9% | 6.7ms | 0.0% | 0us | `internal:streams/duplex` | `internal:streams/duplex:2` |
| 3.8% | 5.3ms | 0.9% | 1.3ms | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:278` |
| 3.1% | 4.2ms | 0.0% | 0us | `internal:streams/legacy` | `internal:streams/legacy:2` |
| 2.9% | 3.9ms | 2.9% | 3.9ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 2.9% | 3.9ms | 0.0% | 0us | `internal:validators` | `internal:validators:2` |
| 2.9% | 3.9ms | 0.0% | 0us | `node:path` | `node:path:2` |
| 2.9% | 3.9ms | 0.0% | 0us | `_assemble` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:530` |
| 2.6% | 3.5ms | 0.8% | 1.1ms | `(module)` | `/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts:1` |
| 2.5% | 3.5ms | 0.0% | 0us | `bound get` | `[native code]` |
| 2.0% | 2.7ms | 0.7% | 1.0ms | `res` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:320` |
| 2.0% | 2.7ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6282` |
| 2.0% | 2.7ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7879` |
| 1.9% | 2.6ms | 0.0% | 0us | `bound extend` | `[native code]` |
| 1.8% | 2.5ms | 1.8% | 2.5ms | `markBufferedResponse` | `/Users/Marky/Desktop/$/rossa/src/core/lifecycle.ts:14` |
| 1.7% | 2.3ms | 0.0% | 0us | `bun:sql` | `bun:sql:7` |
| 1.7% | 2.3ms | 0.0% | 0us | `_assemble` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:508` |
| 1.2% | 1.6ms | 1.2% | 1.6ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:1` |
| 1.1% | 1.5ms | 1.1% | 1.5ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts` |
| 1.1% | 1.5ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:27` |
| 1.1% | 1.5ms | 0.0% | 0us | `Rossa` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:98` |
| 1.0% | 1.4ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:3941` |
| 1.0% | 1.4ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:3537` |
| 1.0% | 1.4ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:4004` |
| 1.0% | 1.4ms | 1.0% | 1.4ms | `Response` | `[native code]` |
| 1.0% | 1.4ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:2077` |
| 1.0% | 1.4ms | 1.0% | 1.4ms | `guard` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/memoizer.js` |
| 1.0% | 1.4ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:268` |
| 1.0% | 1.4ms | 0.0% | 0us | `ZodTransform` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 1.0% | 1.4ms | 0.0% | 0us | `preprocess` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1532` |
| 1.0% | 1.4ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1194` |
| 1.0% | 1.4ms | 0.0% | 0us | `transform` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1230` |
| 1.0% | 1.4ms | 1.0% | 1.4ms | `__exportAll` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs` |
| 1.0% | 1.4ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:4295` |
| 1.0% | 1.3ms | 0.0% | 0us | `internal:streams/readable` | `internal:streams/readable:2` |
| 1.0% | 1.3ms | 0.0% | 0us | `extend` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:464` |
| 1.0% | 1.3ms | 1.0% | 1.3ms | `extended` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:470` |
| 1.0% | 1.3ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:612` |
| 1.0% | 1.3ms | 1.0% | 1.3ms | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:119` |
| 0.9% | 1.3ms | 0.0% | 0us | `ZodNumber` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 0.9% | 1.3ms | 0.9% | 1.3ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:586` |
| 0.9% | 1.3ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:1098` |
| 0.9% | 1.3ms | 0.0% | 0us | `_number` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:325` |
| 0.9% | 1.3ms | 0.9% | 1.3ms | `encode` | `[native code]` |
| 0.9% | 1.2ms | 0.0% | 0us | `_assemble` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:521` |
| 0.9% | 1.2ms | 0.9% | 1.2ms | `set` | `[native code]` |
| 0.9% | 1.2ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:3951` |
| 0.9% | 1.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:165` |
| 0.9% | 1.2ms | 0.9% | 1.2ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` |
| 0.9% | 1.2ms | 0.0% | 0us | `ZodUnknown` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:100` |
| 0.9% | 1.2ms | 0.0% | 0us | `looseObject` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:922` |
| 0.9% | 1.2ms | 0.0% | 0us | `_unknown` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:460` |
| 0.9% | 1.2ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6546` |
| 0.9% | 1.2ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6997` |
| 0.9% | 1.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7880` |
| 0.9% | 1.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:1325` |
| 0.9% | 1.2ms | 0.9% | 1.2ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js` |
| 0.9% | 1.2ms | 0.0% | 0us | `ZodNull` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 0.9% | 1.2ms | 0.0% | 0us | `_null` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:447` |
| 0.9% | 1.2ms | 0.0% | 0us | `internal:sql/postgres` | `internal:sql/postgres:2` |
| 0.9% | 1.2ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:851` |
| 0.9% | 1.2ms | 0.0% | 0us | `ZodObject` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 0.9% | 1.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:425` |
| 0.9% | 1.2ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1088` |
| 0.9% | 1.2ms | 0.9% | 1.2ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1017` |
| 0.9% | 1.2ms | 0.0% | 0us | `clone` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:334` |
| 0.8% | 1.2ms | 0.8% | 1.2ms | `negotiate` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts` |
| 0.8% | 1.2ms | 0.0% | 0us | `res` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:329` |
| 0.8% | 1.1ms | 0.8% | 1.1ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:378` |
| 0.8% | 1.1ms | 0.0% | 0us | `some` | `[native code]` |
| 0.8% | 1.1ms | 0.0% | 0us | `async processRouter` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:180` |
| 0.8% | 1.1ms | 0.8% | 1.1ms | `get query` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:308` |
| 0.8% | 1.1ms | 0.0% | 0us | `get` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:14` |
| 0.8% | 1.0ms | 0.8% | 1.0ms | `Uint32Array` | `[native code]` |
| 0.8% | 1.0ms | 0.0% | 0us | `node:zlib` | `node:zlib:419` |
| 0.7% | 1.0ms | 0.7% | 1.0ms | `stringify` | `[native code]` |
| 0.7% | 1.0ms | 0.0% | 0us | `toUint8` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts:97` |
| 0.7% | 1.0ms | 0.0% | 0us | `url` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:302` |
| 0.7% | 1.0ms | 0.0% | 0us | `req` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:80` |
| 0.7% | 1.0ms | 0.7% | 1.0ms | `URL` | `[native code]` |

## Function Details

### `Symbol`
`[native code]` | Self: 45.3% (61.7ms) | Total: 45.3% (61.7ms) | Samples: 1

**Called by:**
- `$constructor` (1)

### `anonymous`
`[native code]` | Self: 20.8% (28.3ms) | Total: 43.7% (59.6ms) | Samples: 7

**Called by:**
- `node:crypto` (3)
- `internal:streams/duplex` (3)
- `internal:streams/transform` (3)
- `internal:streams/lazy_transform` (3)
- `bun:sql` (2)
- `internal:streams/legacy` (1)
- `node:path` (1)
- `internal:validators` (1)
- `internal:streams/readable` (1)
- `node:zlib` (1)
- `internal:sql/postgres` (1)

**Calls:**
- `internal:streams/duplex` (3)
- `internal:streams/transform` (3)
- `internal:streams/lazy_transform` (3)
- `internal:streams/legacy` (1)
- `internal:validators` (1)
- `internal:streams/readable` (1)
- `internal:sql/postgres` (1)

### `req`
`/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:75` | Self: 5.5% (7.5ms) | Total: 5.5% (7.5ms) | Samples: 1

**Called by:**
- `async test` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` | Self: 2.9% (3.9ms) | Total: 2.9% (3.9ms) | Samples: 3

**Called by:**
- `(anonymous)` (3)

### `markBufferedResponse`
`/Users/Marky/Desktop/$/rossa/src/core/lifecycle.ts:14` | Self: 1.8% (2.5ms) | Total: 1.8% (2.5ms) | Samples: 1

**Called by:**
- `_assemble` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:1` | Self: 1.2% (1.6ms) | Total: 1.2% (1.6ms) | Samples: 1

**Called by:**
- `res` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts` | Self: 1.1% (1.5ms) | Total: 1.1% (1.5ms) | Samples: 1

**Called by:**
- `Rossa` (1)

### `async runGlobalPipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` | Self: 1.0% (1.4ms) | Total: 34.9% (47.6ms) | Samples: 1

**Called by:**
- `async (anonymous)` (25)
- `async pipeline` (9)

**Calls:**
- `async (anonymous)` (26)
- `async (anonymous)` (7)

### `Response`
`[native code]` | Self: 1.0% (1.4ms) | Total: 1.0% (1.4ms) | Samples: 1

**Called by:**
- `_assemble` (1)

### `guard`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/memoizer.js` | Self: 1.0% (1.4ms) | Total: 1.0% (1.4ms) | Samples: 1

**Called by:**
- `(anonymous)` (1)

### `__exportAll`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs` | Self: 1.0% (1.4ms) | Total: 1.0% (1.4ms) | Samples: 1

**Called by:**
- `(module)` (1)

### `extended`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:470` | Self: 1.0% (1.3ms) | Total: 1.0% (1.3ms) | Samples: 1

**Called by:**
- `extend` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:119` | Self: 1.0% (1.3ms) | Total: 1.0% (1.3ms) | Samples: 1

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:278` | Self: 0.9% (1.3ms) | Total: 3.8% (5.3ms) | Samples: 1

**Called by:**
- `async test` (4)

**Calls:**
- `res` (2)
- `res` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:586` | Self: 0.9% (1.3ms) | Total: 0.9% (1.3ms) | Samples: 1

**Called by:**
- `init` (1)

### `encode`
`[native code]` | Self: 0.9% (1.3ms) | Total: 0.9% (1.3ms) | Samples: 1

**Called by:**
- `_assemble` (1)

### `set`
`[native code]` | Self: 0.9% (1.2ms) | Total: 0.9% (1.2ms) | Samples: 1

**Called by:**
- `_assemble` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` | Self: 0.9% (1.2ms) | Total: 0.9% (1.2ms) | Samples: 1

**Called by:**
- `ZodUnknown` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js` | Self: 0.9% (1.2ms) | Total: 0.9% (1.2ms) | Samples: 1

**Called by:**
- `init` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1017` | Self: 0.9% (1.2ms) | Total: 0.9% (1.2ms) | Samples: 1

**Called by:**
- `init` (1)

### `negotiate`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts` | Self: 0.8% (1.2ms) | Total: 0.8% (1.2ms) | Samples: 1

**Called by:**
- `res` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:378` | Self: 0.8% (1.1ms) | Total: 0.8% (1.1ms) | Samples: 1

**Called by:**
- `some` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts:1` | Self: 0.8% (1.1ms) | Total: 2.6% (3.5ms) | Samples: 1

**Calls:**
- `bun:sql` (2)

### `get query`
`/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:308` | Self: 0.8% (1.1ms) | Total: 0.8% (1.1ms) | Samples: 1

**Called by:**
- `get` (1)

### `async one`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:43` | Self: 0.8% (1.1ms) | Total: 20.2% (27.5ms) | Samples: 1

**Called by:**
- `(module)` (9)
- `(module)` (7)

**Calls:**
- `async one` (15)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` | Self: 0.8% (1.0ms) | Total: 26.5% (36.1ms) | Samples: 1

**Called by:**
- `async runGlobalPipeline` (26)

**Calls:**
- `async interceptor` (25)

### `Uint32Array`
`[native code]` | Self: 0.8% (1.0ms) | Total: 0.8% (1.0ms) | Samples: 1

**Called by:**
- `node:zlib` (1)

### `res`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:320` | Self: 0.7% (1.0ms) | Total: 2.0% (2.7ms) | Samples: 1

**Called by:**
- `async test` (2)

**Calls:**
- `(anonymous)` (1)

### `stringify`
`[native code]` | Self: 0.7% (1.0ms) | Total: 0.7% (1.0ms) | Samples: 1

**Called by:**
- `toUint8` (1)

### `URL`
`[native code]` | Self: 0.7% (1.0ms) | Total: 0.7% (1.0ms) | Samples: 1

**Called by:**
- `url` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:4004` | Self: 0.0% (0us) | Total: 1.0% (1.4ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `bun:sql`
`bun:sql:7` | Self: 0.0% (0us) | Total: 1.7% (2.3ms) | Samples: 0

**Called by:**
- `(module)` (2)

**Calls:**
- `anonymous` (2)

### `Rossa`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:98` | Self: 0.0% (0us) | Total: 1.1% (1.5ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `(anonymous)` (1)

### `req`
`/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:80` | Self: 0.0% (0us) | Total: 0.7% (1.0ms) | Samples: 0

**Called by:**
- `async test` (1)

**Calls:**
- `url` (1)

### `node:zlib`
`node:zlib:419` | Self: 0.0% (0us) | Total: 0.8% (1.0ms) | Samples: 0

**Calls:**
- `Uint32Array` (1)

### `toUint8`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts:97` | Self: 0.0% (0us) | Total: 0.7% (1.0ms) | Samples: 0

**Called by:**
- `_assemble` (1)

**Calls:**
- `stringify` (1)

### `async interceptor`
`/Users/Marky/Desktop/$/rossa/src/guard/@/base.guard.ts:83` | Self: 0.0% (0us) | Total: 25.7% (35.0ms) | Samples: 0

**Called by:**
- `async (anonymous)` (25)

**Calls:**
- `async (anonymous)` (25)

### `node:zlib`
`node:zlib:2` | Self: 0.0% (0us) | Total: 11.2% (15.2ms) | Samples: 0

**Calls:**
- `anonymous` (1)

### `_assemble`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:508` | Self: 0.0% (0us) | Total: 1.7% (2.3ms) | Samples: 0

**Called by:**
- `bound get` (2)

**Calls:**
- `toUint8` (1)
- `encode` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6282` | Self: 0.0% (0us) | Total: 2.0% (2.7ms) | Samples: 0

**Called by:**
- `(anonymous)` (2)

**Calls:**
- `(anonymous)` (2)

### `init`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:65` | Self: 0.0% (0us) | Total: 6.7% (9.1ms) | Samples: 0

**Called by:**
- `ZodNumber` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `ZodTransform` (1)
- `ZodObject` (1)
- `ZodNull` (1)
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:612` | Self: 0.0% (0us) | Total: 1.0% (1.3ms) | Samples: 0

**Calls:**
- `bound extend` (1)

### `res`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:329` | Self: 0.0% (0us) | Total: 0.8% (1.2ms) | Samples: 0

**Called by:**
- `async test` (1)

**Calls:**
- `negotiate` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:26` | Self: 0.0% (0us) | Total: 25.7% (35.0ms) | Samples: 0

**Called by:**
- `async interceptor` (25)

**Calls:**
- `async runGlobalPipeline` (25)

### `get`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:14` | Self: 0.0% (0us) | Total: 0.8% (1.1ms) | Samples: 0

**Called by:**
- `bound get` (1)

**Calls:**
- `get query` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:165` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Calls:**
- `looseObject` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:50` | Self: 0.0% (0us) | Total: 9.2% (12.6ms) | Samples: 0

**Calls:**
- `async one` (9)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7879` | Self: 0.0% (0us) | Total: 2.0% (2.7ms) | Samples: 0

**Calls:**
- `(anonymous)` (2)

### `internal:streams/lazy_transform`
`internal:streams/lazy_transform:2` | Self: 0.0% (0us) | Total: 4.9% (6.7ms) | Samples: 0

**Called by:**
- `anonymous` (3)

**Calls:**
- `anonymous` (3)

### `async pipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:158` | Self: 0.0% (0us) | Total: 9.2% (12.5ms) | Samples: 0

**Called by:**
- `async test` (9)

**Calls:**
- `async pipeline` (9)

### `some`
`[native code]` | Self: 0.0% (0us) | Total: 0.8% (1.1ms) | Samples: 0

**Called by:**
- `async processRouter` (1)

**Calls:**
- `(anonymous)` (1)

### `_assemble`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:521` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `async (anonymous)` (1)

**Calls:**
- `set` (1)

### `bound extend`
`[native code]` | Self: 0.0% (0us) | Total: 1.9% (2.6ms) | Samples: 0

**Called by:**
- `(module)` (1)
- `(module)` (1)

**Calls:**
- `clone` (1)
- `extend` (1)

### `bound get`
`[native code]` | Self: 0.0% (0us) | Total: 2.5% (3.5ms) | Samples: 0

**Called by:**
- `async (anonymous)` (3)

**Calls:**
- `_assemble` (2)
- `get` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:46` | Self: 0.0% (0us) | Total: 10.9% (14.9ms) | Samples: 0

**Calls:**
- `async one` (7)

### `async processRouter`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:210` | Self: 0.0% (0us) | Total: 13.7% (18.7ms) | Samples: 0

**Called by:**
- `async (anonymous)` (7)
- `async processRouter` (6)

**Calls:**
- `async processRouter` (6)
- `async runLocalPipeline` (6)
- `async processRouter` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:3951` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:425` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Calls:**
- `bound extend` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1194` | Self: 0.0% (0us) | Total: 1.0% (1.4ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:268` | Self: 0.0% (0us) | Total: 1.0% (1.4ms) | Samples: 0

**Calls:**
- `preprocess` (1)

### `extend`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:464` | Self: 0.0% (0us) | Total: 1.0% (1.3ms) | Samples: 0

**Called by:**
- `bound extend` (1)

**Calls:**
- `extended` (1)

### `_null`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:447` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `ZodNull` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1088` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `internal:sql/postgres`
`internal:sql/postgres:2` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:851` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `_number`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:325` | Self: 0.0% (0us) | Total: 0.9% (1.3ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `ZodNumber` (1)

### `ZodTransform`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 1.0% (1.4ms) | Samples: 0

**Called by:**
- `transform` (1)

**Calls:**
- `init` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7880` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Calls:**
- `(anonymous)` (1)

### `preprocess`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1532` | Self: 0.0% (0us) | Total: 1.0% (1.4ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `transform` (1)

### `internal:streams/duplex`
`internal:streams/duplex:2` | Self: 0.0% (0us) | Total: 4.9% (6.7ms) | Samples: 0

**Called by:**
- `anonymous` (3)

**Calls:**
- `anonymous` (3)

### `internal:streams/readable`
`internal:streams/readable:2` | Self: 0.0% (0us) | Total: 1.0% (1.3ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `transform`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1230` | Self: 0.0% (0us) | Total: 1.0% (1.4ms) | Samples: 0

**Called by:**
- `preprocess` (1)

**Calls:**
- `ZodTransform` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6997` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `async one`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:40` | Self: 0.0% (0us) | Total: 19.4% (26.4ms) | Samples: 0

**Called by:**
- `async one` (15)

**Calls:**
- `async test` (15)

### `async pipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:156` | Self: 0.0% (0us) | Total: 9.2% (12.5ms) | Samples: 0

**Called by:**
- `async pipeline` (9)

**Calls:**
- `async runGlobalPipeline` (9)

### `clone`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js:334` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `bound extend` (1)

**Calls:**
- `ZodObject` (1)

### `ZodObject`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `clone` (1)

**Calls:**
- `init` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6546` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:1325` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Calls:**
- `_null` (1)

### `looseObject`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:922` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `_unknown` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:201` | Self: 0.0% (0us) | Total: 6.4% (8.7ms) | Samples: 0

**Called by:**
- `async runLocalPipeline` (6)

**Calls:**
- `bound get` (3)
- `_assemble` (2)
- `_assemble` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts:27` | Self: 0.0% (0us) | Total: 1.1% (1.5ms) | Samples: 0

**Calls:**
- `Rossa` (1)

### `_unknown`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:460` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `looseObject` (1)

**Calls:**
- `ZodUnknown` (1)

### `url`
`/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:302` | Self: 0.0% (0us) | Total: 0.7% (1.0ms) | Samples: 0

**Called by:**
- `req` (1)

**Calls:**
- `URL` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:4295` | Self: 0.0% (0us) | Total: 1.0% (1.4ms) | Samples: 0

**Calls:**
- `__exportAll` (1)

### `internal:streams/legacy`
`internal:streams/legacy:2` | Self: 0.0% (0us) | Total: 3.1% (4.2ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `node:path`
`node:path:2` | Self: 0.0% (0us) | Total: 2.9% (3.9ms) | Samples: 0

**Calls:**
- `anonymous` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:149` | Self: 0.0% (0us) | Total: 7.3% (9.9ms) | Samples: 0

**Called by:**
- `async runGlobalPipeline` (7)

**Calls:**
- `async processRouter` (7)

### `ZodNull`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `_null` (1)

**Calls:**
- `init` (1)

### `internal:streams/transform`
`internal:streams/transform:2` | Self: 0.0% (0us) | Total: 4.9% (6.7ms) | Samples: 0

**Called by:**
- `anonymous` (3)

**Calls:**
- `anonymous` (3)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:3941` | Self: 0.0% (0us) | Total: 1.0% (1.4ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `$constructor`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:111` | Self: 0.0% (0us) | Total: 45.3% (61.7ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `Symbol` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:1098` | Self: 0.0% (0us) | Total: 0.9% (1.3ms) | Samples: 0

**Calls:**
- `_number` (1)

### `ZodNumber`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 0.9% (1.3ms) | Samples: 0

**Called by:**
- `_number` (1)

**Calls:**
- `init` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:2077` | Self: 0.0% (0us) | Total: 1.0% (1.4ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `guard` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs:8` | Self: 0.0% (0us) | Total: 10.9% (14.9ms) | Samples: 0

**Called by:**
- `(anonymous)` (2)
- `(module)` (2)
- `(module)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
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
- `(anonymous)` (1)

### `_assemble`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:530` | Self: 0.0% (0us) | Total: 2.9% (3.9ms) | Samples: 0

**Called by:**
- `async (anonymous)` (2)

**Calls:**
- `Response` (1)
- `markBufferedResponse` (1)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:280` | Self: 0.0% (0us) | Total: 6.3% (8.6ms) | Samples: 0

**Called by:**
- `async test` (2)

**Calls:**
- `req` (1)
- `req` (1)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:286` | Self: 0.0% (0us) | Total: 28.6% (39.0ms) | Samples: 0

**Called by:**
- `async one` (15)
- `async test` (9)

**Calls:**
- `async test` (9)
- `async pipeline` (9)
- `async test` (4)
- `async test` (2)

### `ZodUnknown`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:100` | Self: 0.0% (0us) | Total: 0.9% (1.2ms) | Samples: 0

**Called by:**
- `_unknown` (1)

**Calls:**
- `(anonymous)` (1)

### `node:crypto`
`node:crypto:2` | Self: 0.0% (0us) | Total: 4.9% (6.7ms) | Samples: 0

**Calls:**
- `anonymous` (3)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:374` | Self: 0.0% (0us) | Total: 45.3% (61.7ms) | Samples: 0

**Calls:**
- `$constructor` (1)

### `async runLocalPipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` | Self: 0.0% (0us) | Total: 6.4% (8.7ms) | Samples: 0

**Called by:**
- `async processRouter` (6)

**Calls:**
- `async (anonymous)` (6)

### `internal:validators`
`internal:validators:2` | Self: 0.0% (0us) | Total: 2.9% (3.9ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `async processRouter`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:180` | Self: 0.0% (0us) | Total: 0.8% (1.1ms) | Samples: 0

**Called by:**
- `async processRouter` (1)

**Calls:**
- `some` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:3537` | Self: 0.0% (0us) | Total: 1.0% (1.4ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

## Files

| Self% | Self | File |
|------:|-----:|------|
| 71.5% | 97.4ms | `[native code]` |
| 7.2% | 9.9ms | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts` |
| 3.9% | 5.4ms | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts` |
| 2.9% | 3.9ms | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 2.0% | 2.7ms | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts` |
| 1.9% | 2.5ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js` |
| 1.8% | 2.5ms | `/Users/Marky/Desktop/$/rossa/src/core/lifecycle.ts` |
| 1.8% | 2.4ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js` |
| 1.0% | 1.4ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/memoizer.js` |
| 1.0% | 1.4ms | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs` |
| 1.0% | 1.3ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/util.js` |
| 1.0% | 1.3ms | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs` |
| 0.8% | 1.2ms | `/Users/Marky/Desktop/$/rossa/src/http/res/res.compressor.ts` |
| 0.8% | 1.1ms | `/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts` |
| 0.8% | 1.1ms | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts` |
