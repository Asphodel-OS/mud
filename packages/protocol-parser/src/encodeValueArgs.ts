import {
  StaticPrimitiveType,
  DynamicPrimitiveType,
  isStaticAbiType,
  isDynamicAbiType,
  StaticAbiType,
  DynamicAbiType,
} from "@latticexyz/schema-type/internal";
import { concatHex } from "viem";
import { encodeField } from "./encodeField";
import { SchemaToPrimitives, ValueArgs, ValueSchema } from "./common";
import { encodeLengths } from "./encodeLengths";
import { isReservedFieldName } from "./reservedFields";
import { staticAbiTypeToByteLength } from "@latticexyz/schema-type/internal";

export function encodeValueArgs<TSchema extends ValueSchema>(
  valueSchema: TSchema,
  value: SchemaToPrimitives<TSchema>,
): ValueArgs {
  const valueSchemaEntries = Object.entries(valueSchema);
  const staticFields = valueSchemaEntries.filter(([, type]) => isStaticAbiType(type)) as [string, StaticAbiType][];
  const dynamicFields = valueSchemaEntries.filter(([, type]) => isDynamicAbiType(type)) as [string, DynamicAbiType][];
  // TODO: validate <=5 dynamic fields
  // TODO: validate <=28 total fields

  const values = value as Record<string, unknown>;

  // Reserved fields are always encoded as zeros, whatever the value holds for them
  const encodedStaticValues = staticFields.map(([name, type]) =>
    isReservedFieldName(name)
      ? (`0x${"00".repeat(staticAbiTypeToByteLength[type])}` as const)
      : encodeField(type, values[name] as StaticPrimitiveType),
  );
  const encodedDynamicValues = dynamicFields.map(([name, type]) =>
    encodeField(type, values[name] as DynamicPrimitiveType),
  );

  const encodedLengths = encodeLengths(encodedDynamicValues);

  return {
    staticData: concatHex(encodedStaticValues),
    encodedLengths,
    dynamicData: concatHex(encodedDynamicValues),
  };
}
