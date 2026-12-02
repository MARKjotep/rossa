import { describe, expect, it, spyOn } from "bun:test";
import { Methods, Rossa, route } from "../../src/index";

@route("/sensitive-failure")
class SensitiveFailureController extends Methods {
  get(): Response {
    throw new Error("bearer=super-secret-cookie-value");
  }
}

describe("framework error log redaction", () => {
  it("returns a bodyless 500 and logs only a fixed marker", async () => {
    const log = spyOn(console, "error").mockImplementation(() => {});
    try {
      const app = new Rossa({ Encoding: "none", logError: true });
      app.register(SensitiveFailureController);
      const response = await app.test(
        new Request("http://localhost/sensitive-failure"),
      );

      expect(response.status).toBe(500);
      expect(await response.text()).toBe("");
      expect(log.mock.calls.flat().join(" ")).toContain("[rossa] Request failed.");
      expect(log.mock.calls.flat().join(" ")).not.toContain("super-secret-cookie-value");
    } finally {
      log.mockRestore();
    }
  });
});
