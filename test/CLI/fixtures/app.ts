import { Methods, operation, Rossa, route } from "../../../src/index";

@route("/cli-fixture")
class FixtureController extends Methods {
  @operation({ operationId: "cliFixtureGet", responses: { "200": { description: "ok" } }, security: [] })
  get(): Response {
    return new Response("fixture");
  }
}

export const app = new Rossa();
app.register(FixtureController);
