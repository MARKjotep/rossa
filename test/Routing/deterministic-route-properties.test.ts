import { describe, expect, it } from "bun:test";
import { Methods } from "../../src/router/methods.router";
import { route } from "../../src/router/@";
import { RouterManager } from "../../src/router/router.main";

const SEED = 0x5eed_232;
const CASE_COUNT = 48;

class TestRouter extends RouterManager {
  matchHttp(path: string) {
    return this.match("GET", path);
  }
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x1_0000_0000;
  };
}

function token(random: () => number, length: number): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length }, () => alphabet[Math.floor(random() * alphabet.length)]).join("");
}

function makeRoute(path: string) {
  @route(path)
  class GeneratedRoute extends Methods {
    get() {
      return new Response("matched");
    }
  }
  return GeneratedRoute;
}

describe("deterministic generated route path properties", () => {
  it("keeps generated literal/parameter matches stable across query and slash boundaries", () => {
    const random = seededRandom(SEED);
    const router = new TestRouter();
    const generated = Array.from({ length: CASE_COUNT }, (_, index) => {
      const literal = `lit-${index}-${token(random, 5)}`;
      const first = token(random, 4);
      const second = token(random, 6);
      const routePath = `/property/${literal}/:first/:second`;
      return { index, literal, first, second, routePath, routeClass: makeRoute(routePath) };
    });

    router.register(...generated.map(({ routeClass }) => routeClass));

    for (const { index, literal, first, second, routePath, routeClass } of generated) {
      const seedCase = `seed=0x${SEED.toString(16)} case=${index}`;
      const basePath = `/property/${literal}/${first}/${second}`;
      const expectedParams = { first, second };

      for (const path of [basePath, `${basePath}/`, `${basePath}?q=kept-out&n=${index}`]) {
        const result = router.matchHttp(path);
        expect(result.controller, `${seedCase} route=${routePath} input=${path}`).toBe(routeClass);
        expect(result.params, `${seedCase} route=${routePath} input=${path}`).toEqual(expectedParams);
        expect(router.matchHttp(path).params, `${seedCase} repeat input=${path}`).toEqual(expectedParams);
      }

      const wrongLiteral = router.matchHttp(`/property/${literal.toUpperCase()}/${first}/${second}`);
      expect(wrongLiteral.controller, `${seedCase} case-sensitive literal`).toBeUndefined();
    }
  });

  it("preserves raw encoded parameter text in generated cases", () => {
    const random = seededRandom(SEED ^ 0x0bad_c0de);
    const router = new TestRouter();
    const routeClass = makeRoute("/property-encoded/:value/:suffix");
    router.register(routeClass);

    const encodedValues = ["a%2Fb", "%E2%9C%93", "bad%ZZ", "plus+sign"];
    for (let index = 0; index < encodedValues.length; index++) {
      const value = encodedValues[index]!;
      const suffix = token(random, 7);
      const path = `/property-encoded/${value}/${suffix}?seed=${SEED}`;
      const seedCase = `seed=0x${(SEED ^ 0x0bad_c0de).toString(16)} case=${index}`;
      const result = router.matchHttp(path);

      expect(result.controller, `${seedCase} input=${path}`).toBe(routeClass);
      expect(result.params, `${seedCase} input=${path}`).toEqual({ value, suffix });
    }
  });
});
