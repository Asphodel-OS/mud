import { SchemaToPrimitives, ValueSchema, isReservedFieldName } from "@latticexyz/protocol-parser/internal";
import { schemaAbiTypeToDefaultValue } from "@latticexyz/schema-type/internal";

export function schemaToDefaults<TSchema extends ValueSchema>(valueSchema: TSchema): SchemaToPrimitives<TSchema> {
  return Object.fromEntries(
    Object.entries(valueSchema)
      .filter(([key]) => !isReservedFieldName(key))
      .map(([key, abiType]) => [key, schemaAbiTypeToDefaultValue[abiType]]),
  ) as SchemaToPrimitives<TSchema>;
}
