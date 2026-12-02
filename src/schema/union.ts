import {
  Schema,
  type AnySchema,
  type InferSchema,
  type Issue,
  type SchemaState,
  createIssue,
} from "./types";
import type { StandardJSONSchemaOptions } from "./standard";
import { withSchemaState } from "./json-schema";

/** The output type of a union of schema instances. */
export type InferUnion<Schemas extends readonly AnySchema[]> = InferSchema<
  Schemas[number]
>;

interface UnionOptions {
  state?: SchemaState;
}

/** Schema that tries branches in order and returns the first successful output. */
export class UnionSchema<
  Schemas extends readonly [AnySchema, ...AnySchema[]],
> extends Schema<InferUnion<Schemas>> {
  private readonly _schemas: Schemas;

  constructor(schemas: Schemas, options: UnionOptions = {}) {
    super(options.state);
    if (schemas.length === 0) {
      throw new RangeError("A union schema requires at least one branch");
    }
    // Own the list so later changes to the caller's array cannot change parsing.
    this._schemas = [...schemas] as unknown as Schemas;
  }

  protected _clone(): this {
    return new UnionSchema(this._schemas, {
      state: { ...this._state },
    }) as this;
  }

  protected _jsonSchema(
    options: StandardJSONSchemaOptions,
  ): Record<string, unknown> {
    return withSchemaState(
      { anyOf: this._schemas.map((schema) => schema.toJSONSchema(options)) },
      this._state,
    );
  }

  protected _validate(
    value: unknown,
    path: (string | number)[],
    issues: Issue[],
  ): InferUnion<Schemas> | undefined {
    const failures: { branch: number; issues: Issue[] }[] = [];

    for (let index = 0; index < this._schemas.length; index += 1) {
      const schema = this._schemas[index];
      if (!schema) continue;

      const branchIssues: Issue[] = [];
      const parsed = schema._run(value, path, branchIssues);
      if (branchIssues.length === 0) return parsed as InferUnion<Schemas>;
      failures.push({ branch: index, issues: branchIssues });
    }

    for (const failure of failures) {
      for (const issue of failure.issues) {
        issues.push(createIssue(
          "invalid_union",
          issue.path,
          `union branch ${failure.branch}: ${issue.message}`,
        ));
      }
    }

    return undefined;
  }
}
