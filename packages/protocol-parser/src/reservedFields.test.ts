import { describe, expect, it } from "vitest";
import { attest } from "@ark/attest";
import { decodeValueArgs } from "./decodeValueArgs";
import { encodeValueArgs } from "./encodeValueArgs";
import { valueSchemaToFieldLayoutHex } from "./valueSchemaToFieldLayoutHex";
import { isReservedFieldName, omitReservedFields } from "./reservedFields";
import { SchemaToPrimitives } from "./common";
import { getValue } from "./getValue";

// reserved runs at the start, middle and end of the static fields
const valueSchema = {
  __reservedStart: "bytes4",
  a: "uint32",
  __reservedMid: "bytes12",
  b: "uint64",
  flag: "bool",
  __reservedEnd: "bytes3",
  s: "string",
} as const;

const staticData =
  "0x" +
  "00000000" + // __reservedStart
  "11223344" + // a
  "000000000000000000000000" + // __reservedMid
  "0102030405060708" + // b
  "01" + // flag
  "000000"; // __reservedEnd

describe("reserved fields", () => {
  it("detects reserved field names", () => {
    expect(isReservedFieldName("__reserved")).toBe(true);
    expect(isReservedFieldName("__reservedMid")).toBe(true);
    expect(isReservedFieldName("__reserved0")).toBe(true);
    expect(isReservedFieldName("reserved")).toBe(false);
    expect(isReservedFieldName("_reserved")).toBe(false);
    expect(isReservedFieldName("a")).toBe(false);
  });

  it("includes reserved bytes in the field layout", () => {
    expect(valueSchemaToFieldLayoutHex(valueSchema)).toBe(
      "0x0020060104040c08010300000000000000000000000000000000000000000000",
    );
  });

  it("encodes reserved fields as zeros", () => {
    const value = { a: 0x11223344, b: 0x0102030405060708n, flag: true, s: "hi" };
    const encoded = encodeValueArgs(valueSchema, value);
    expect(encoded.staticData).toBe(staticData);
    expect(encoded.dynamicData).toBe("0x6869");

    // a value for a reserved field is ignored
    const withJunk = { ...value, __reservedMid: "0xffffffffffffffffffffffff" } as typeof value;
    expect(encodeValueArgs(valueSchema, withJunk).staticData).toBe(staticData);
  });

  it("decodes around reserved fields and hides them", () => {
    const encodedLengths = encodeValueArgs(valueSchema, { a: 0, b: 0n, flag: false, s: "hi" }).encodedLengths;
    // junk in every reserved run must not leak into the typed fields
    const junk = "0x" + "ffffffff" + "11223344" + "ff".repeat(12) + "0102030405060708" + "01" + "ffffff";

    for (const data of [staticData, junk]) {
      const value = decodeValueArgs(valueSchema, {
        staticData: data as `0x${string}`,
        encodedLengths,
        dynamicData: "0x6869",
      });
      expect(value).toStrictEqual({ a: 0x11223344, b: 0x0102030405060708n, flag: true, s: "hi" });
    }
  });

  it("hides reserved fields in types", () => {
    attest<{ a: number; b: bigint; flag: boolean; s: string }, SchemaToPrimitives<typeof valueSchema>>();
    attest<{ a: "uint32" }, omitReservedFields<{ __reserved0: "bytes8"; a: "uint32" }>>();
    expect(omitReservedFields({ __reserved0: "bytes8", a: "uint32" })).toStrictEqual({ a: "uint32" });
  });

  it("omits reserved fields from a record's value", () => {
    const table = {
      schema: {
        id: { type: "bytes32", internalType: "bytes32" },
        a: { type: "uint32", internalType: "uint32" },
        __reserved0: { type: "bytes28", internalType: "bytes28" },
      },
      key: ["id"],
    } as const;
    expect(getValue(table, { id: "0x01", a: 1 } as never)).toStrictEqual({ a: 1 });
  });
});
