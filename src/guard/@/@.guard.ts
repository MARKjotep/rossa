import "reflect-metadata";

import { Refl } from "@ohmyqt/u";
import type { GuardReturnType } from "./base.guard";
import type { Methods } from "@/router";

export const GUARD_KEY = "rossa:guard";

export type DecoratorKind =
  "class" | "method" | "getter" | "setter" | "field" | "accessor";

export function use(...middlewares: GuardReturnType[]) {
  const methodDecorator = Refl.decorateArray(
    GUARD_KEY,
    ["method"],
    middlewares,
  );

  return function (target: any, context: any) {
    const kind = context?.kind ?? "class";

    if (kind === "method") {
      return methodDecorator(target, context);
    }

    if (kind !== "class") {
      throw new Error(
        `Invalid decorator usage. Expected class or method, but applied to a ${kind}.`,
      );
    }

    // Empty class decorators stay a no-op, matching Refl.decorateArray.
    if (middlewares.length === 0) return target;

    // Refl.get.class uses Reflect.getMetadata, so this includes inherited
    // metadata. Copy before appending so decorating one subclass cannot
    // mutate the parent's or a sibling's guard chain.
    const metadataKey = `${GUARD_KEY}:class`;
    const inheritedOrExisting = new Refl<GuardReturnType>(
      metadataKey,
      target,
    ).get();
    new Refl<GuardReturnType>(metadataKey, target).set([
      ...inheritedOrExisting,
      ...middlewares,
    ]);

    return target;
  };
}
