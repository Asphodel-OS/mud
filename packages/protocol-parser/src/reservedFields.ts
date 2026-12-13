/**
 * Reserved fields (Asphodel fork).
 *
 * A value field whose name starts with this prefix is a reserved run of static bytes: it is part of the
 * table's registered value schema and FieldLayout (so it occupies static bytes at its position), but
 * tablegen renders no accessors for it, generated code always encodes it as zeros, and decoders hide it.
 * A later schema extension may claim the bytes as typed fields at the same offset.
 *
 * In the store config, declare one as `__reserved<suffix>: "bytes<N>"` (1 <= N <= 32) at the position
 * in the static field order where the spare bytes should live.
 */
export const reservedFieldPrefix = "__reserved";

export type reservedFieldName = `${typeof reservedFieldPrefix}${string}`;

export function isReservedFieldName(fieldName: string): fieldName is reservedFieldName {
  return fieldName.startsWith(reservedFieldPrefix);
}

/** Drop reserved fields from an object type keyed by field name. */
export type omitReservedFields<fields> = {
  [fieldName in keyof fields as fieldName extends reservedFieldName ? never : fieldName]: fields[fieldName];
};

/** Drop reserved fields from an object keyed by field name. */
export function omitReservedFields<fields extends Record<string, unknown>>(fields: fields): omitReservedFields<fields> {
  return Object.fromEntries(
    Object.entries(fields).filter(([fieldName]) => !isReservedFieldName(fieldName)),
  ) as omitReservedFields<fields>;
}
