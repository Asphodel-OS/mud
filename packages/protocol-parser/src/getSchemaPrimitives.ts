import { Schema } from "@latticexyz/config";
import { SchemaAbiTypeToPrimitiveType } from "@latticexyz/schema-type/internal";
import { reservedFieldName } from "./reservedFields";

/** Reserved fields (`__reserved*`) are hidden. */
export type getSchemaPrimitives<schema extends Schema> = {
  readonly [fieldName in keyof schema as fieldName extends reservedFieldName
    ? never
    : fieldName]: SchemaAbiTypeToPrimitiveType<schema[fieldName]["type"]>;
};
