import { expect, it } from "bun:test";
import { ctx, Req, Res, Rossa } from "../../src";
import { Heder } from "../../src/http/headr";

it("keeps context fields writable, enumerable and local to the request", () => {
  const app = new Rossa();
  const makeContext = () =>
    new ctx(new Res({}, new Req(new Request("http://localhost/")), app.fileServer));
  const first = makeContext();
  const second = makeContext();

  for (const field of ["headr", "form", "query", "jwtData"] as const) {
    expect(Object.getOwnPropertyDescriptor(first, field)).toEqual({
      value: first[field],
      configurable: true,
      enumerable: true,
      writable: true,
    });
    expect(first[field]).not.toBe(second[field]);
  }

  first.headr.add("X-Example", "first");
  expect(second.headr.done).toEqual({});
  first.form.value = "first";
  first.query.value = "first";
  first.jwtData.value = "first";
  expect(second.form).toEqual({});
  expect(second.query).toEqual({});
  expect(second.jwtData).toEqual({});

  const replacements = {
    headr: new Heder(),
    form: { value: "replacement" },
    query: { value: "replacement" },
    jwtData: { value: "replacement" },
  };
  Object.assign(first, replacements);
  for (const field of ["headr", "form", "query", "jwtData"] as const) {
    expect(first[field]).toBe(replacements[field]);
  }
});

it("copies supplied headers when creating a builder", () => {
  const initial = { "X-Example": "original" };
  const builder = new Heder(initial);
  builder.add("X-Example", "updated");
  expect(initial["X-Example"]).toBe("original");
  expect(builder.done["X-Example"]).toBe("updated");
});
