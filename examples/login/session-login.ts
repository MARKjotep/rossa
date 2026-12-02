import { SQL } from "bun";
import {
  DbRepository,
  Methods,
  Rossa,
  DbSchema,
  SessionAuthInterface,
  route,
  session,
  sqliteDialect,
  t,
} from "../../src/index";
import type { AuthConfig, ctx } from "../../src/index";
import { SqliteSessionStore } from "./sqlite-session-store";
import { loginInputSchema, registrationInputSchema } from "./input-schemas";

interface UserRow {
  id: number;
  email: string;
  passwordHash: string;
}

export const db = new SQL(
  process.env.DATABASE_URL ?? "sqlite://login-sessions.sqlite",
);
const users = new DbRepository(
  db,
  new DbSchema<UserRow>(
    "users",
    {
      id: t.serial().primary,
      email: t.text().notNull.unique,
      passwordHash: t.text().notNull,
    },
    sqliteDialect,
  ),
);

const secret = process.env.AUTH_SECRET;
if (!secret) throw new Error("Set AUTH_SECRET to a long random secret.");

@route("/auth/register")
class RegisterRoute extends Methods {
  async post({ req, res }: ctx) {
    const parsed = registrationInputSchema.safeParse(await req.json());
    if (!parsed.success) {
      return res.error(
        400,
        "Provide an email and a password of at least 12 characters.",
      );
    }
    const { password } = parsed.data;
    const email = parsed.data.email.toLowerCase();
    try {
      const user = await users.insert({
        email,
        passwordHash: await Bun.password.hash(password),
      } as UserRow);
      return res.status(201).json({ user: { id: user?.id, email } });
    } catch {
      return res.error(409, "Email is already registered.");
    }
  }
}

@route("/auth/login")
class LoginRoute extends Methods {
  async post({ req, res, session: current }: ctx) {
    const parsed = loginInputSchema.safeParse(await req.json());
    if (!parsed.success) return res.error(400, "Provide a valid email and password.");
    const { email, password } = parsed.data;
    const user = email
      ? await users.find({ email: email.toLowerCase() })
      : null;
    if (
      !user ||
      !(await Bun.password.verify(password, user.passwordHash))
    ) {
      return res.error(401, "Invalid email or password.");
    }
    if (!current)
      return res.error(500, "Session middleware is not configured.");
    // The session guard detects this mutation and commits it through the
    // versioned store after the handler returns.
    (current as any).userID = user.id;
    (current as any).email = user.email;
    return res.json({ user: { id: user.id, email: user.email } });
  }
}

@route("/auth/me")
class MeRoute extends Methods {
  get({ res, session: current }: ctx) {
    if (!(current as any)?.userID) return res.error(401, "Not logged in.");
    return res.json({
      user: { id: (current as any).userID, email: (current as any).email },
    });
  }
}

const sessionStore = new SqliteSessionStore<Record<string, any>>(db);
const sessions = new SessionAuthInterface({ COOKIE_SECURE: false }, secret, sessionStore);
await Promise.all([users.create(), sessionStore.init()]);
export const app = new Rossa();
app.use(session(sessions));
app.register(RegisterRoute, LoginRoute, MeRoute);
if (import.meta.main) {
  const server = app.serve({ hostname: "127.0.0.1", port: Number(process.env.PORT ?? 3000) });
  console.log(
    `Session login example listening on http://127.0.0.1:${server.port}`,
  );
}
