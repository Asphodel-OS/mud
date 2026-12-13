import { describe, expect, it } from "vitest";
import { getTableColumns } from "drizzle-orm";
import { resourceToHex } from "@latticexyz/common";
import { createWorld, getComponentValue } from "@latticexyz/recs";
import { defineTable } from "@latticexyz/store/internal";
import { buildTable as buildPostgresTable } from "./postgres-decoded/buildTable";
import { buildTable as buildSqliteTable } from "./sqlite/buildTable";
import { tableToComponent } from "./recs/tableToComponent";
import { schemaToDefaults } from "./schemaToDefaults";

const partialTable = {
  address: "0xffffffffffffffffffffffffffffffffffffffff",
  tableId: resourceToHex({ type: "table", namespace: "", name: "Account" }),
  namespace: "",
  name: "Account",
  keySchema: { id: "uint256" },
  valueSchema: { __reservedStart: "bytes4", flags: "uint32", __reserved0: "bytes12", balance: "uint128" },
} as const;

describe("reserved fields are hidden", () => {
  it("get no postgres-decoded column", () => {
    const columns = Object.keys(getTableColumns(buildPostgresTable(partialTable)));
    expect(columns).toStrictEqual(["id", "flags", "balance", "__keyBytes", "__lastUpdatedBlockNumber"]);
  });

  it("get no sqlite column", () => {
    const columns = Object.keys(getTableColumns(buildSqliteTable(partialTable)));
    expect(columns.filter((name) => !name.startsWith("__"))).toStrictEqual(["id", "flags", "balance"]);
    expect(columns).not.toContain("__reserved0");
    expect(columns).not.toContain("__reservedStart");
  });

  it("get no recs component field", () => {
    const table = defineTable({
      label: "Account",
      schema: { id: "uint256", flags: "uint32", __reserved0: "bytes12", balance: "uint128" },
      key: ["id"],
    });
    const component = tableToComponent(createWorld(), table);
    expect(Object.keys(component.schema)).toStrictEqual([
      "flags",
      "balance",
      "__staticData",
      "__encodedLengths",
      "__dynamicData",
    ]);
    // the metadata keeps the full value schema, which decoding needs for the offsets
    expect(Object.keys(component.metadata.valueSchema)).toStrictEqual(["flags", "__reserved0", "balance"]);
    expect(getComponentValue(component, "0x01" as never)).toBeUndefined();
  });

  it("get no default value", () => {
    expect(schemaToDefaults(partialTable.valueSchema)).toStrictEqual({ flags: 0, balance: 0n });
  });
});
