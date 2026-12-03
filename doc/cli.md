# Rossa CLI

The `rossa` executable is included in the published package. It requires Bun
1.4.5 or newer and can show help without loading an application:

```sh
bunx rossa help
bunx rossa generate controller Notes
bunx rossa generate resource Notes --out .
```

Scaffolding writes a decorated `Methods` class under `src/` and a registration
test under `test/`. Resource scaffolds are starting points: they return an empty
collection and a `501` response for creation until the application supplies
storage and behavior. The CLI refuses to replace existing files and rejects
absolute, escaping, or symlink-escaping output paths.

Route listing, contract generation, and diagnostics require an explicit project
entry point. Export the already configured application as `app`:

```ts
// src/app.ts
import { Rossa } from "rossa";

export const app = new Rossa();
// Register controllers and app.usePlugin(...) explicitly here.
```

```sh
bunx rossa routes --entry src/app.ts
bunx rossa contracts --entry src/app.ts --out generated --title "Notes API" --version 1.0.0
bunx rossa diagnostics --entry src/app.ts
```

Use `--export name` when the exported app has another name. Commands import
that module and read the app's existing route descriptors or redacted local
diagnostics. They do not discover files, register plugins, call `start()` or
`serve()`, or bind a listener. Keep the entry module safe to import: module
top-level code runs when Bun loads it, so put listener startup behind an
explicit executable guard in the application rather than in the exported app
module. Diagnostics use the framework's redacted snapshot contract and output
stable JSON. Generated contract output contains `openapi.json` and
`fetch-client.ts` and is written without overwriting existing files.

## Discovery decision

Controller and resource discovery is intentionally not enabled. Bun supports
multiple operating systems and project layouts; filesystem enumeration order
is not a stable registration order, glob results can vary with case handling,
and re-exported or aliased classes make duplicate/ambiguous discovery hard to
diagnose consistently. Importing discovered files also executes their module
initializers. Explicit `app.register(...)` and `app.usePlugin(...)` preserve
application-owned registration order, make ambiguity a compile-time/code
review concern, and avoid loading unrelated files during inspection. The CLI
therefore reads the explicit app's router snapshot and never infers plugin
registration from source files.
