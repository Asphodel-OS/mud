import { describe, expect, it } from "vitest";
import { defineTable } from "./table";
import { defineStore } from "./store";
import { getValueSchema, getSchemaTypes, valueSchemaToFieldLayoutHex } from "@latticexyz/protocol-parser/internal";

describe("reserved fields", () => {
  it("accepts reserved runs at the start, middle and end of the static fields", () => {
    const table = defineTable({
      label: "Reserved",
      schema: {
        id: "bytes32",
        __reservedStart: "bytes4",
        a: "uint32",
        __reservedMid: "bytes12",
        b: "uint64",
        __reservedEnd: "bytes3",
        s: "string",
      },
      key: ["id"],
    });

    // reserved fields stay in the resolved schema, in their position, so the registered schema and layout include them
    expect(Object.keys(table.schema)).toStrictEqual([
      "id",
      "__reservedStart",
      "a",
      "__reservedMid",
      "b",
      "__reservedEnd",
      "s",
    ]);
    expect(table.schema.__reservedMid).toStrictEqual({ type: "bytes12", internalType: "bytes12" });
    expect(valueSchemaToFieldLayoutHex(getSchemaTypes(getValueSchema(table)))).toBe(
      // total 31 bytes, 5 static fields, 1 dynamic field; lengths 4, 4, 12, 8, 3
      "0x001f050104040c0803" + "00".repeat(23),
    );
  });

  it("doesn't count reserved fields towards the default data struct", () => {
    const single = defineTable({
      label: "Single",
      schema: { id: "bytes32", value: "uint32", __reserved0: "bytes28" },
      key: ["id"],
    });
    expect(single.codegen.dataStruct).toBe(false);

    const double = defineTable({
      label: "Double",
      schema: { id: "bytes32", a: "uint32", __reserved0: "bytes24", b: "uint32" },
      key: ["id"],
    });
    expect(double.codegen.dataStruct).toBe(true);
  });

  it("works in a store config and in table shorthands", () => {
    const config = defineStore({
      tables: {
        Account: {
          schema: { id: "uint256", flags: "uint32", __reserved0: "bytes12", balance: "uint128" },
          key: ["id"],
        },
        Shorthand: { id: "bytes32", value: "uint32", __reserved0: "bytes28" },
      },
    });
    expect(Object.keys(config.tables.Account.schema)).toStrictEqual(["id", "flags", "__reserved0", "balance"]);
    expect(Object.keys(config.tables.Shorthand.schema)).toStrictEqual(["id", "value", "__reserved0"]);
  });

  it("throws if a reserved field is part of the key", () => {
    expect(() =>
      defineTable({
        label: "Bad",
        schema: { __reserved0: "bytes32", value: "uint32" },
        key: ["__reserved0"],
      }),
    ).toThrow("Reserved field `__reserved0` can't be part of the key.");
  });

  it("throws if a reserved field is not bytes1 to bytes32", () => {
    for (const type of ["uint96", "string", "bytes", "bytes12[]", "bool", "address"] as const) {
      expect(() =>
        defineTable({
          label: "Bad",
          schema: { id: "bytes32", value: "uint32", __reserved0: type },
          key: ["id"],
        }),
      ).toThrow(`Reserved field \`__reserved0\` must have a \`bytes1\`–\`bytes32\` type`);
    }
  });

  it("throws if a reserved field uses a user type", () => {
    expect(() =>
      defineStore({
        userTypes: { Spare: { type: "bytes12", filePath: "path/to/Spare.sol" } },
        tables: {
          Bad: { schema: { id: "bytes32", value: "uint32", __reserved0: "Spare" }, key: ["id"] },
        },
      }),
    ).toThrow(`Reserved field \`__reserved0\` must have a \`bytes1\`–\`bytes32\` type`);
  });

  it("throws if a shorthand has an invalid reserved field", () => {
    expect(() =>
      defineStore({
        tables: { Bad: { id: "bytes32", value: "uint32", __reserved0: "uint96" } },
      }),
    ).toThrow(`Reserved field \`__reserved0\` must have a \`bytes1\`–\`bytes32\` type`);
  });

  it("throws if every value field is reserved", () => {
    expect(() =>
      defineTable({
        label: "Bad",
        schema: { id: "bytes32", __reserved0: "bytes8" },
        key: ["id"],
      }),
    ).toThrow("A table needs at least one value field that is not reserved.");
  });
});
