import { describe, expect, it } from "bun:test";
import { Refl } from "@xyrah/u";
import { GUARD_KEY, use } from "../../src/guard/@/@.guard";
import type { GuardReturnType } from "../../src/guard/@/base.guard";

const guard = (id: string): GuardReturnType =>
  Object.assign(
    async (_ctx: any, next: () => Promise<Response> | Response) => next(),
    { _middlewareId: id, id },
  ) as GuardReturnType;

const classGuards = (target: Function) =>
  Refl.get.class(GUARD_KEY, target) as GuardReturnType[];

describe("class guard metadata", () => {
  it("isolates subclass guard chains while retaining inherited order", () => {
    const base = guard("base");
    const left = guard("left");
    const right = guard("right");

    @use(base)
    class Base {}

    @use(left)
    class Left extends Base {}

    @use(right)
    class Right extends Base {}

    class Undecorated extends Base {}

    expect(classGuards(Base)).toEqual([base]);
    expect(classGuards(Left)).toEqual([base, left]);
    expect(classGuards(Right)).toEqual([base, right]);
    expect(classGuards(Undecorated)).toEqual([base]);
  });

  it("preserves bottom-up stacking order and treats empty use as a no-op", () => {
    const firstApplied = guard("first-applied");
    const secondApplied = guard("second-applied");

    @use(secondApplied)
    @use(firstApplied)
    class Stacked {}

    @use()
    class Empty {}

    expect(classGuards(Stacked)).toEqual([firstApplied, secondApplied]);
    expect(classGuards(Empty)).toEqual([]);
  });
});
