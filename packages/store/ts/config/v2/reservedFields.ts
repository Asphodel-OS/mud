import { isReservedFieldName } from "@latticexyz/protocol-parser/internal";
import { hasOwnKey } from "./generics";
import { SchemaInput } from "./input";
import { AbiTypeScope, Scope } from "./scope";

/** `bytes1` … `bytes32`: the type of a reserved field sets the number of bytes it reserves */
const reservedFieldTypePattern = /^bytes([1-9]|[12][0-9]|3[0-2])$/;

/**
 * Validates reserved fields (`__reserved<suffix>: "bytes<N>"`, see `reservedFieldPrefix`).
 * A reserved field can sit anywhere in the static field order and a table can have several of them.
 * It must not be part of the key, its type must be a plain `bytes1`–`bytes32`, and the table must keep
 * at least one value field that is not reserved.
 */
export function validateReservedFields<scope extends Scope = AbiTypeScope>(
  schema: SchemaInput,
  key: readonly string[],
  scope: scope = AbiTypeScope as unknown as scope,
): void {
  const fieldNames = Object.keys(schema);
  const reservedFieldNames = fieldNames.filter(isReservedFieldName);
  if (reservedFieldNames.length === 0) return;

  for (const fieldName of reservedFieldNames) {
    if (key.includes(fieldName)) {
      throw new Error(`Reserved field \`${fieldName}\` can't be part of the key.`);
    }
    const internalType = schema[fieldName] ?? "";
    const abiType = hasOwnKey(scope.types, internalType) ? scope.types[internalType] : undefined;
    if (!reservedFieldTypePattern.test(internalType) || abiType !== internalType) {
      throw new Error(
        `Reserved field \`${fieldName}\` must have a \`bytes1\`–\`bytes32\` type (its size in bytes), but has type \`${internalType}\`.`,
      );
    }
  }

  if (!fieldNames.some((fieldName) => !key.includes(fieldName) && !isReservedFieldName(fieldName))) {
    throw new Error(`A table needs at least one value field that is not reserved.`);
  }
}

/** Number of value fields that get generated accessors (reserved fields excluded) */
export function countVisibleValueFields(schema: SchemaInput, key: readonly string[]): number {
  return Object.keys(schema).filter((fieldName) => !key.includes(fieldName) && !isReservedFieldName(fieldName)).length;
}
