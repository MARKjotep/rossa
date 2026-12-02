# CPU Profile

| Duration | Samples | Interval | Functions |
|----------|---------|----------|----------|
| 78.5ms | 32 | 1.0ms | 93 |

**Top 10:** `_parseAsync` 18.5%, `node:zlib` 15.4%, `anonymous` 9.9%, `async one` 8.7%, `registerProvider` 6.3%, `get` 5.5%, `(anonymous)` 3.4%, `text` 3.4%, `entries` 2.7%, `ZodObject` 2.3%

## Hot Functions (Self Time)

| Self% | Self | Total% | Total | Function | Location |
|------:|-----:|-------:|------:|----------|----------|
| 18.5% | 14.5ms | 18.5% | 14.5ms | `_parseAsync` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/parse.js` |
| 15.4% | 12.1ms | 15.4% | 12.1ms | `node:zlib` | `node:zlib:510` |
| 9.9% | 7.7ms | 25.9% | 20.3ms | `anonymous` | `[native code]` |
| 8.7% | 6.8ms | 26.7% | 21.0ms | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:43` |
| 6.3% | 4.9ms | 6.3% | 4.9ms | `registerProvider` | `/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js` |
| 5.5% | 4.3ms | 5.5% | 4.3ms | `get` | `[native code]` |
| 3.4% | 2.7ms | 3.4% | 2.7ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 3.4% | 2.6ms | 3.4% | 2.6ms | `text` | `[native code]` |
| 2.7% | 2.1ms | 2.7% | 2.1ms | `entries` | `[native code]` |
| 2.3% | 1.8ms | 2.3% | 1.8ms | `ZodObject` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:100` |
| 2.2% | 1.8ms | 2.2% | 1.8ms | `node:crypto` | `node:crypto:108` |
| 2.1% | 1.6ms | 18.0% | 14.1ms | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:40` |
| 1.9% | 1.4ms | 1.9% | 1.4ms | `bound transform` | `[native code]` |
| 1.7% | 1.3ms | 1.7% | 1.3ms | `createSocketConfig` | `/Users/Marky/Desktop/$/rossa/src/wss/config.wss.ts` |
| 1.7% | 1.3ms | 9.6% | 7.5ms | `async pipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:158` |
| 1.6% | 1.3ms | 1.6% | 1.3ms | `Response` | `[native code]` |
| 1.6% | 1.2ms | 1.6% | 1.2ms | `route` | `/Users/Marky/Desktop/$/rossa/src/router/@/@.router.ts` |
| 1.6% | 1.2ms | 1.6% | 1.2ms | `has` | `[native code]` |
| 1.6% | 1.2ms | 1.6% | 1.2ms | `map` | `[native code]` |
| 1.6% | 1.2ms | 2.7% | 2.1ms | `get query` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:308` |
| 1.5% | 1.2ms | 1.5% | 1.2ms | `URL` | `[native code]` |
| 1.5% | 1.2ms | 1.5% | 1.2ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js` |
| 1.4% | 1.1ms | 1.4% | 1.1ms | `mergeGuards` | `/Users/Marky/Desktop/$/rossa/src/guard/@/merge.guard.ts:22` |
| 1.1% | 890us | 25.5% | 20.0ms | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:286` |

## Call Tree (Total Time)

| Total% | Total | Self% | Self | Function | Location |
|-------:|------:|------:|-----:|----------|----------|
| 31.5% | 24.8ms | 0.0% | 0us | `async runGlobalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` |
| 26.7% | 21.0ms | 8.7% | 6.8ms | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:43` |
| 25.9% | 20.3ms | 9.9% | 7.7ms | `anonymous` | `[native code]` |
| 25.5% | 20.0ms | 1.1% | 890us | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:286` |
| 23.6% | 18.6ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` |
| 23.6% | 18.6ms | 0.0% | 0us | `async interceptor` | `/Users/Marky/Desktop/$/rossa/src/guard/@/base.guard.ts:83` |
| 23.6% | 18.6ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:26` |
| 18.5% | 14.5ms | 18.5% | 14.5ms | `_parseAsync` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/parse.js` |
| 18.5% | 14.5ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/parse.js:40` |
| 18.0% | 14.1ms | 2.1% | 1.6ms | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:40` |
| 18.0% | 14.1ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs:8` |
| 15.4% | 12.1ms | 15.4% | 12.1ms | `node:zlib` | `node:zlib:510` |
| 14.8% | 11.6ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:46` |
| 13.8% | 10.9ms | 0.0% | 0us | `async processRouter` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:210` |
| 11.9% | 9.3ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:50` |
| 9.6% | 7.5ms | 1.7% | 1.3ms | `async pipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:158` |
| 7.8% | 6.2ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:149` |
| 7.8% | 6.2ms | 0.0% | 0us | `async pipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:156` |
| 6.3% | 4.9ms | 6.3% | 4.9ms | `registerProvider` | `/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js` |
| 6.3% | 4.9ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js:53` |
| 6.3% | 4.9ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js:1414` |
| 6.3% | 4.9ms | 0.0% | 0us | `CreateMetadataProvider` | `/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js:1027` |
| 6.3% | 4.9ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js:29` |
| 6.3% | 4.9ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js:85` |
| 5.9% | 4.7ms | 0.0% | 0us | `async runLocalPipeline` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` |
| 5.9% | 4.7ms | 0.0% | 0us | `async (anonymous)` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:201` |
| 5.9% | 4.6ms | 0.0% | 0us | `node:path` | `node:path:2` |
| 5.9% | 4.6ms | 0.0% | 0us | `internal:validators` | `internal:validators:2` |
| 5.5% | 4.3ms | 5.5% | 4.3ms | `get` | `[native code]` |
| 4.7% | 3.7ms | 0.0% | 0us | `init` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:65` |
| 3.9% | 3.0ms | 0.0% | 0us | `object` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:906` |
| 3.5% | 2.8ms | 0.0% | 0us | `res` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:331` |
| 3.5% | 2.8ms | 0.0% | 0us | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:278` |
| 3.4% | 2.7ms | 3.4% | 2.7ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 3.4% | 2.7ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7879` |
| 3.4% | 2.6ms | 3.4% | 2.6ms | `text` | `[native code]` |
| 3.4% | 2.6ms | 0.0% | 0us | `async one` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:42` |
| 2.7% | 2.1ms | 2.7% | 2.1ms | `entries` | `[native code]` |
| 2.7% | 2.1ms | 1.6% | 1.2ms | `get query` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:308` |
| 2.7% | 2.1ms | 0.0% | 0us | `get` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:14` |
| 2.3% | 1.8ms | 2.3% | 1.8ms | `ZodObject` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:100` |
| 2.3% | 1.8ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:1147` |
| 2.2% | 1.8ms | 2.2% | 1.8ms | `node:crypto` | `node:crypto:108` |
| 2.1% | 1.6ms | 0.0% | 0us | `node:crypto` | `node:crypto:2` |
| 2.1% | 1.6ms | 0.0% | 0us | `internal:streams/lazy_transform` | `internal:streams/lazy_transform:2` |
| 2.1% | 1.6ms | 0.0% | 0us | `internal:streams/duplex` | `internal:streams/duplex:2` |
| 2.1% | 1.6ms | 0.0% | 0us | `internal:streams/transform` | `internal:streams/transform:2` |
| 2.0% | 1.6ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:1217` |
| 2.0% | 1.6ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:2067` |
| 2.0% | 1.6ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:1120` |
| 2.0% | 1.6ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:3951` |
| 2.0% | 1.6ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6282` |
| 1.9% | 1.5ms | 0.0% | 0us | `isWSS` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:369` |
| 1.9% | 1.5ms | 0.0% | 0us | `async processRouter` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:173` |
| 1.9% | 1.4ms | 1.9% | 1.4ms | `bound transform` | `[native code]` |
| 1.9% | 1.4ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/auth-UMQCo-ad.mjs:155` |
| 1.8% | 1.4ms | 0.0% | 0us | `internal:sql/pool` | `internal:sql/pool:6` |
| 1.8% | 1.4ms | 0.0% | 0us | `internal:sql/postgres` | `internal:sql/postgres:9` |
| 1.8% | 1.4ms | 0.0% | 0us | `bun:sql` | `bun:sql:7` |
| 1.8% | 1.4ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts:1` |
| 1.7% | 1.3ms | 1.7% | 1.3ms | `createSocketConfig` | `/Users/Marky/Desktop/$/rossa/src/wss/config.wss.ts` |
| 1.7% | 1.3ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/src/wss/config.wss.ts:236` |
| 1.6% | 1.3ms | 0.0% | 0us | `_assemble` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:530` |
| 1.6% | 1.3ms | 1.6% | 1.3ms | `Response` | `[native code]` |
| 1.6% | 1.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:11` |
| 1.6% | 1.2ms | 1.6% | 1.2ms | `route` | `/Users/Marky/Desktop/$/rossa/src/router/@/@.router.ts` |
| 1.6% | 1.2ms | 1.6% | 1.2ms | `has` | `[native code]` |
| 1.6% | 1.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:202` |
| 1.6% | 1.2ms | 0.0% | 0us | `_assemble` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:519` |
| 1.6% | 1.2ms | 0.0% | 0us | `_buildHeaders` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:500` |
| 1.6% | 1.2ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1088` |
| 1.6% | 1.2ms | 0.0% | 0us | `safeHeaders` | `/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:45` |
| 1.6% | 1.2ms | 0.0% | 0us | `ZodObject` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 1.6% | 1.2ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:851` |
| 1.6% | 1.2ms | 0.0% | 0us | `init` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:61` |
| 1.6% | 1.2ms | 1.6% | 1.2ms | `map` | `[native code]` |
| 1.6% | 1.2ms | 0.0% | 0us | `_enum` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1138` |
| 1.6% | 1.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:429` |
| 1.5% | 1.2ms | 0.0% | 0us | `get url` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:302` |
| 1.5% | 1.2ms | 0.0% | 0us | `async test` | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:280` |
| 1.5% | 1.2ms | 0.0% | 0us | `req` | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:80` |
| 1.5% | 1.2ms | 1.5% | 1.2ms | `URL` | `[native code]` |
| 1.5% | 1.2ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:119` |
| 1.5% | 1.2ms | 0.0% | 0us | `_number` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:325` |
| 1.5% | 1.2ms | 0.0% | 0us | `ZodNumber` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` |
| 1.5% | 1.2ms | 1.5% | 1.2ms | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js` |
| 1.4% | 1.1ms | 0.0% | 0us | `(module)` | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:29` |
| 1.4% | 1.1ms | 0.0% | 0us | `register` | `/Users/Marky/Desktop/$/rossa/src/router/router.main.ts:217` |
| 1.4% | 1.1ms | 1.4% | 1.1ms | `mergeGuards` | `/Users/Marky/Desktop/$/rossa/src/guard/@/merge.guard.ts:22` |
| 1.4% | 1.1ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6283` |
| 1.4% | 1.1ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:5077` |
| 1.4% | 1.1ms | 0.0% | 0us | `(anonymous)` | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6016` |
| 1.1% | 876us | 0.0% | 0us | `bound get` | `[native code]` |

## Function Details

### `_parseAsync`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/parse.js` | Self: 18.5% (14.5ms) | Total: 18.5% (14.5ms) | Samples: 1

**Called by:**
- `(module)` (1)

### `node:zlib`
`node:zlib:510` | Self: 15.4% (12.1ms) | Total: 15.4% (12.1ms) | Samples: 1

### `anonymous`
`[native code]` | Self: 9.9% (7.7ms) | Total: 25.9% (20.3ms) | Samples: 3

**Called by:**
- `bun:sql` (1)
- `node:crypto` (1)
- `internal:sql/postgres` (1)
- `node:path` (1)
- `internal:validators` (1)
- `internal:streams/duplex` (1)
- `internal:streams/transform` (1)
- `internal:sql/pool` (1)
- `internal:streams/lazy_transform` (1)

**Calls:**
- `internal:sql/postgres` (1)
- `internal:validators` (1)
- `internal:streams/duplex` (1)
- `internal:streams/transform` (1)
- `internal:sql/pool` (1)
- `internal:streams/lazy_transform` (1)

### `async one`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:43` | Self: 8.7% (6.8ms) | Total: 26.7% (21.0ms) | Samples: 2

**Called by:**
- `(module)` (7)
- `(module)` (6)

**Calls:**
- `async one` (11)

### `registerProvider`
`/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js` | Self: 6.3% (4.9ms) | Total: 6.3% (4.9ms) | Samples: 1

**Called by:**
- `CreateMetadataProvider` (1)

### `get`
`[native code]` | Self: 5.5% (4.3ms) | Total: 5.5% (4.3ms) | Samples: 3

**Called by:**
- `res` (2)
- `isWSS` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` | Self: 3.4% (2.7ms) | Total: 3.4% (2.7ms) | Samples: 2

**Called by:**
- `(anonymous)` (2)

### `text`
`[native code]` | Self: 3.4% (2.6ms) | Total: 3.4% (2.6ms) | Samples: 2

**Called by:**
- `async one` (2)

### `entries`
`[native code]` | Self: 2.7% (2.1ms) | Total: 2.7% (2.1ms) | Samples: 2

**Called by:**
- `get query` (1)
- `safeHeaders` (1)

### `ZodObject`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:100` | Self: 2.3% (1.8ms) | Total: 2.3% (1.8ms) | Samples: 1

**Called by:**
- `object` (1)

### `node:crypto`
`node:crypto:108` | Self: 2.2% (1.8ms) | Total: 2.2% (1.8ms) | Samples: 1

### `async one`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:40` | Self: 2.1% (1.6ms) | Total: 18.0% (14.1ms) | Samples: 1

**Called by:**
- `async one` (11)

**Calls:**
- `async test` (10)

### `bound transform`
`[native code]` | Self: 1.9% (1.4ms) | Total: 1.9% (1.4ms) | Samples: 1

**Called by:**
- `(module)` (1)

### `createSocketConfig`
`/Users/Marky/Desktop/$/rossa/src/wss/config.wss.ts` | Self: 1.7% (1.3ms) | Total: 1.7% (1.3ms) | Samples: 1

**Called by:**
- `(module)` (1)

### `async pipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:158` | Self: 1.7% (1.3ms) | Total: 9.6% (7.5ms) | Samples: 1

**Called by:**
- `async test` (6)

**Calls:**
- `async pipeline` (5)

### `Response`
`[native code]` | Self: 1.6% (1.3ms) | Total: 1.6% (1.3ms) | Samples: 1

**Called by:**
- `_assemble` (1)

### `route`
`/Users/Marky/Desktop/$/rossa/src/router/@/@.router.ts` | Self: 1.6% (1.2ms) | Total: 1.6% (1.2ms) | Samples: 1

**Called by:**
- `(module)` (1)

### `has`
`[native code]` | Self: 1.6% (1.2ms) | Total: 1.6% (1.2ms) | Samples: 1

**Called by:**
- `init` (1)

### `map`
`[native code]` | Self: 1.6% (1.2ms) | Total: 1.6% (1.2ms) | Samples: 1

**Called by:**
- `_enum` (1)

### `get query`
`/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:308` | Self: 1.6% (1.2ms) | Total: 2.7% (2.1ms) | Samples: 1

**Called by:**
- `get` (2)

**Calls:**
- `entries` (1)

### `URL`
`[native code]` | Self: 1.5% (1.2ms) | Total: 1.5% (1.2ms) | Samples: 1

**Called by:**
- `get url` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js` | Self: 1.5% (1.2ms) | Total: 1.5% (1.2ms) | Samples: 1

**Called by:**
- `init` (1)

### `mergeGuards`
`/Users/Marky/Desktop/$/rossa/src/guard/@/merge.guard.ts:22` | Self: 1.4% (1.1ms) | Total: 1.4% (1.1ms) | Samples: 1

**Called by:**
- `register` (1)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:286` | Self: 1.1% (890us) | Total: 25.5% (20.0ms) | Samples: 1

**Called by:**
- `async one` (10)
- `async test` (6)

**Calls:**
- `async test` (6)
- `async pipeline` (6)
- `async test` (2)
- `async test` (1)

### `internal:sql/postgres`
`internal:sql/postgres:9` | Self: 0.0% (0us) | Total: 1.8% (1.4ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:26` | Self: 0.0% (0us) | Total: 23.6% (18.6ms) | Samples: 0

**Called by:**
- `async interceptor` (15)

**Calls:**
- `async runGlobalPipeline` (15)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6282` | Self: 0.0% (0us) | Total: 2.0% (1.6ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:11` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Calls:**
- `route` (1)

### `req`
`/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:80` | Self: 0.0% (0us) | Total: 1.5% (1.2ms) | Samples: 0

**Called by:**
- `async test` (1)

**Calls:**
- `get url` (1)

### `internal:streams/lazy_transform`
`internal:streams/lazy_transform:2` | Self: 0.0% (0us) | Total: 2.1% (1.6ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/src/wss/config.wss.ts:236` | Self: 0.0% (0us) | Total: 1.7% (1.3ms) | Samples: 0

**Calls:**
- `createSocketConfig` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:7879` | Self: 0.0% (0us) | Total: 3.4% (2.7ms) | Samples: 0

**Calls:**
- `(anonymous)` (2)

### `internal:validators`
`internal:validators:2` | Self: 0.0% (0us) | Total: 5.9% (4.6ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `async processRouter`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:210` | Self: 0.0% (0us) | Total: 13.8% (10.9ms) | Samples: 0

**Called by:**
- `async (anonymous)` (5)
- `async processRouter` (4)

**Calls:**
- `async processRouter` (4)
- `async runLocalPipeline` (4)
- `async processRouter` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:3951` | Self: 0.0% (0us) | Total: 2.0% (1.6ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `internal:sql/pool`
`internal:sql/pool:6` | Self: 0.0% (0us) | Total: 1.8% (1.4ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `_assemble`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:530` | Self: 0.0% (0us) | Total: 1.6% (1.3ms) | Samples: 0

**Called by:**
- `async (anonymous)` (1)

**Calls:**
- `Response` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/auth-UMQCo-ad.mjs:155` | Self: 0.0% (0us) | Total: 1.9% (1.4ms) | Samples: 0

**Calls:**
- `bound transform` (1)

### `isWSS`
`/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:369` | Self: 0.0% (0us) | Total: 1.9% (1.5ms) | Samples: 0

**Called by:**
- `async processRouter` (1)

**Calls:**
- `get` (1)

### `async one`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:42` | Self: 0.0% (0us) | Total: 3.4% (2.6ms) | Samples: 0

**Calls:**
- `text` (2)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:851` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/src/db/dialects/postgres.ts:1` | Self: 0.0% (0us) | Total: 1.8% (1.4ms) | Samples: 0

**Calls:**
- `bun:sql` (1)

### `init`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:61` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `has` (1)

### `_number`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/api.js:325` | Self: 0.0% (0us) | Total: 1.5% (1.2ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `ZodNumber` (1)

### `_buildHeaders`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:500` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Called by:**
- `_assemble` (1)

**Calls:**
- `safeHeaders` (1)

### `internal:streams/duplex`
`internal:streams/duplex:2` | Self: 0.0% (0us) | Total: 2.1% (1.6ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `safeHeaders`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:45` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Called by:**
- `_buildHeaders` (1)

**Calls:**
- `entries` (1)

### `get`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:14` | Self: 0.0% (0us) | Total: 2.7% (2.1ms) | Samples: 0

**Called by:**
- `bound get` (1)
- `async (anonymous)` (1)

**Calls:**
- `get query` (2)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:1120` | Self: 0.0% (0us) | Total: 2.0% (1.6ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js:85` | Self: 0.0% (0us) | Total: 6.3% (4.9ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `CreateMetadataProvider` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:29` | Self: 0.0% (0us) | Total: 1.4% (1.1ms) | Samples: 0

**Calls:**
- `register` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6283` | Self: 0.0% (0us) | Total: 1.4% (1.1ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `async processRouter`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:173` | Self: 0.0% (0us) | Total: 1.9% (1.5ms) | Samples: 0

**Called by:**
- `async processRouter` (1)

**Calls:**
- `isWSS` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js:29` | Self: 0.0% (0us) | Total: 6.3% (4.9ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `_assemble`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:519` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Called by:**
- `async (anonymous)` (1)

**Calls:**
- `_buildHeaders` (1)

### `async pipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:156` | Self: 0.0% (0us) | Total: 7.8% (6.2ms) | Samples: 0

**Called by:**
- `async pipeline` (5)

**Calls:**
- `async runGlobalPipeline` (5)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:429` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Calls:**
- `_enum` (1)

### `ZodObject`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Called by:**
- `object` (1)

**Calls:**
- `init` (1)

### `async runGlobalPipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` | Self: 0.0% (0us) | Total: 31.5% (24.8ms) | Samples: 0

**Called by:**
- `async (anonymous)` (15)
- `async pipeline` (5)

**Calls:**
- `async (anonymous)` (15)
- `async (anonymous)` (5)

### `bound get`
`[native code]` | Self: 0.0% (0us) | Total: 1.1% (876us) | Samples: 0

**Called by:**
- `async (anonymous)` (1)

**Calls:**
- `get` (1)

### `CreateMetadataProvider`
`/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js:1027` | Self: 0.0% (0us) | Total: 6.3% (4.9ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `registerProvider` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:201` | Self: 0.0% (0us) | Total: 5.9% (4.7ms) | Samples: 0

**Called by:**
- `async runLocalPipeline` (4)

**Calls:**
- `get` (1)
- `bound get` (1)
- `_assemble` (1)
- `_assemble` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:202` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Calls:**
- `object` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:149` | Self: 0.0% (0us) | Total: 7.8% (6.2ms) | Samples: 0

**Called by:**
- `async runGlobalPipeline` (5)

**Calls:**
- `async processRouter` (5)

### `node:path`
`node:path:2` | Self: 0.0% (0us) | Total: 5.9% (4.6ms) | Samples: 0

**Calls:**
- `anonymous` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:1147` | Self: 0.0% (0us) | Total: 2.3% (1.8ms) | Samples: 0

**Calls:**
- `object` (1)

### `internal:streams/transform`
`internal:streams/transform:2` | Self: 0.0% (0us) | Total: 2.1% (1.6ms) | Samples: 0

**Called by:**
- `anonymous` (1)

**Calls:**
- `anonymous` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:6016` | Self: 0.0% (0us) | Total: 1.4% (1.1ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:278` | Self: 0.0% (0us) | Total: 3.5% (2.8ms) | Samples: 0

**Called by:**
- `async test` (2)

**Calls:**
- `res` (2)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:46` | Self: 0.0% (0us) | Total: 14.8% (11.6ms) | Samples: 0

**Calls:**
- `async one` (6)

### `register`
`/Users/Marky/Desktop/$/rossa/src/router/router.main.ts:217` | Self: 0.0% (0us) | Total: 1.4% (1.1ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `mergeGuards` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/schemas.js:1088` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Called by:**
- `init` (1)

**Calls:**
- `init` (1)

### `ZodNumber`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:96` | Self: 0.0% (0us) | Total: 1.5% (1.2ms) | Samples: 0

**Called by:**
- `_number` (1)

**Calls:**
- `init` (1)

### `async interceptor`
`/Users/Marky/Desktop/$/rossa/src/guard/@/base.guard.ts:83` | Self: 0.0% (0us) | Total: 23.6% (18.6ms) | Samples: 0

**Called by:**
- `async (anonymous)` (15)

**Calls:**
- `async (anonymous)` (15)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/parse.js:40` | Self: 0.0% (0us) | Total: 18.5% (14.5ms) | Samples: 0

**Calls:**
- `_parseAsync` (1)

### `get url`
`/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts:302` | Self: 0.0% (0us) | Total: 1.5% (1.2ms) | Samples: 0

**Called by:**
- `req` (1)

**Calls:**
- `URL` (1)

### `(module)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs:119` | Self: 0.0% (0us) | Total: 1.5% (1.2ms) | Samples: 0

**Calls:**
- `_number` (1)

### `object`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:906` | Self: 0.0% (0us) | Total: 3.9% (3.0ms) | Samples: 0

**Called by:**
- `(module)` (1)
- `(module)` (1)

**Calls:**
- `ZodObject` (1)
- `ZodObject` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:2067` | Self: 0.0% (0us) | Total: 2.0% (1.6ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `bun:sql`
`bun:sql:7` | Self: 0.0% (0us) | Total: 1.8% (1.4ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `anonymous` (1)

### `async test`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:280` | Self: 0.0% (0us) | Total: 1.5% (1.2ms) | Samples: 0

**Called by:**
- `async test` (1)

**Calls:**
- `req` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/chunk-vYduTEsO.mjs:8` | Self: 0.0% (0us) | Total: 18.0% (14.1ms) | Samples: 0

**Called by:**
- `(module)` (2)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (2)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:1217` | Self: 0.0% (0us) | Total: 2.0% (1.6ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `_enum`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js:1138` | Self: 0.0% (0us) | Total: 1.6% (1.2ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `map` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs:5077` | Self: 0.0% (0us) | Total: 1.4% (1.1ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `res`
`/Users/Marky/Desktop/$/rossa/src/http/res/res.http.ts:331` | Self: 0.0% (0us) | Total: 3.5% (2.8ms) | Samples: 0

**Called by:**
- `async test` (2)

**Calls:**
- `get` (2)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js:53` | Self: 0.0% (0us) | Total: 6.3% (4.9ms) | Samples: 0

**Called by:**
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)

### `async (anonymous)`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:152` | Self: 0.0% (0us) | Total: 23.6% (18.6ms) | Samples: 0

**Called by:**
- `async runGlobalPipeline` (15)

**Calls:**
- `async interceptor` (15)

### `node:crypto`
`node:crypto:2` | Self: 0.0% (0us) | Total: 2.1% (1.6ms) | Samples: 0

**Calls:**
- `anonymous` (1)

### `async runLocalPipeline`
`/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts:205` | Self: 0.0% (0us) | Total: 5.9% (4.7ms) | Samples: 0

**Called by:**
- `async processRouter` (4)

**Calls:**
- `async (anonymous)` (4)

### `(module)`
`/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts:50` | Self: 0.0% (0us) | Total: 11.9% (9.3ms) | Samples: 0

**Calls:**
- `async one` (7)

### `init`
`/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js:65` | Self: 0.0% (0us) | Total: 4.7% (3.7ms) | Samples: 0

**Called by:**
- `ZodObject` (1)
- `ZodNumber` (1)
- `(anonymous)` (1)

**Calls:**
- `(anonymous)` (1)
- `(anonymous)` (1)
- `(anonymous)` (1)

### `(anonymous)`
`/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js:1414` | Self: 0.0% (0us) | Total: 6.3% (4.9ms) | Samples: 0

**Calls:**
- `(anonymous)` (1)

## Files

| Self% | Self | File |
|------:|-----:|------|
| 29.9% | 23.5ms | `[native code]` |
| 18.5% | 14.5ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/parse.js` |
| 15.4% | 12.1ms | `node:zlib` |
| 10.8% | 8.5ms | `/Users/Marky/Desktop/$/rossa/test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts` |
| 6.3% | 4.9ms | `/Users/Marky/Desktop/$/rossa/node_modules/reflect-metadata/Reflect.js` |
| 3.4% | 2.7ms | `/Users/Marky/Desktop/$/rossa/node_modules/@modelcontextprotocol/server/dist/ajvProvider-DyjnscPj.mjs` |
| 2.8% | 2.2ms | `/Users/Marky/Desktop/$/rossa/src/core/rossa.core.ts` |
| 2.3% | 1.8ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/core/core.js` |
| 2.2% | 1.8ms | `node:crypto` |
| 1.7% | 1.3ms | `/Users/Marky/Desktop/$/rossa/src/wss/config.wss.ts` |
| 1.6% | 1.2ms | `/Users/Marky/Desktop/$/rossa/src/router/@/@.router.ts` |
| 1.6% | 1.2ms | `/Users/Marky/Desktop/$/rossa/src/http/req/req.http.ts` |
| 1.5% | 1.2ms | `/Users/Marky/Desktop/$/rossa/node_modules/zod/v4/classic/schemas.js` |
| 1.4% | 1.1ms | `/Users/Marky/Desktop/$/rossa/src/guard/@/merge.guard.ts` |
