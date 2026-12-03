import type { HeaderObject } from "./headr.type";

export class HeadBase {
  protected data: HeaderObject;

  constructor(initialData: HeaderObject | undefined = undefined) {
    this.data = initialData === undefined ? {} : { ...initialData };
  }

  protected _add(key: string, value: string): this {
    this.data[key] = value;
    return this;
  }

  public add(key: string, value: string): this {
    return this._add(key, value);
  }
}
