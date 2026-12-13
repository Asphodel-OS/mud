import { Table } from "@latticexyz/config";
import { getValueSchema } from "./getValueSchema";
import { getSchemaPrimitives } from "./getSchemaPrimitives";
import { isReservedFieldName } from "./reservedFields";

type PartialTable = Pick<Table, "schema" | "key">;

export function getValue<table extends PartialTable>(
  table: table,
  record: getSchemaPrimitives<table["schema"]>,
): getSchemaPrimitives<getValueSchema<table>> {
  return Object.fromEntries(
    Object.keys(table.schema)
      .filter((fieldName) => !table.key.includes(fieldName) && !isReservedFieldName(fieldName))
      .map((fieldName) => [fieldName, (record as Record<string, unknown>)[fieldName]]),
  ) as never;
}
