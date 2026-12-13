# Reserved fields (Asphodel fork, D6.5 / D6.T7)

A table can keep spare static bytes at any position in its static field order. They are registered on chain like any other field, get no generated accessors, are always written as zeros, and are hidden by the decoders. A later schema extension can claim them as typed fields at the same byte offset.

## Config

A reserved run is a schema entry named `__reserved<suffix>` with a `bytes1`–`bytes32` type; the type sets its size. The suffix only keeps keys unique, so a table can have several runs. A run longer than 32 bytes is written as several entries.

```ts
Account: {
  schema: {
    id: "uint256",
    flags: "uint32",
    __reserved0: "bytes12", // 12 spare bytes right after flags
    balance: "uint128",
  },
  key: ["id"],
},
```

Validation (`ts/config/v2/reservedFields.ts`) rejects a reserved field in `key`, a type other than `bytes1`–`bytes32` (user types and enums included), and a table whose value fields are all reserved. Reserved fields don't count towards the `dataStruct` default or the single-field method rules.

## What this branch does

| Layer    | Behaviour                                                                                                                                                                                                                          |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| On chain | Registered as a plain `bytesN` field named `__reserved…`: it is in the `FieldLayout`, the value `Schema` and the field names of `store:Tables`.                                                                                    |
| Tablegen | No getter, setter, struct member or argument. `encodeStatic` writes `bytesN(0)` in its place, so every full-record write (`set`, `_set`, struct `set`) zeroes it. `decodeStatic` skips it; the offsets of later fields include it. |
| Decoders | `decodeValue` / `decodeValueArgs` drop `__reserved*` keys; `encodeValueArgs` always encodes them as zeros; `SchemaToPrimitives` / `getSchemaPrimitives` omit them from types.                                                      |
| Indexer  | The postgres-decoded and sqlite tables get no column for them. Raw record bytes (`mud.records`) are unchanged.                                                                                                                     |
| Client   | Stash, zustand and recs never see them (recs components have no field for them).                                                                                                                                                   |

The predicate is `isReservedFieldName` in `@latticexyz/protocol-parser/internal` (prefix `__reserved`).

## Not in this branch: claiming the bytes

Claiming needs `extendTable` (D6.T1), which does not exist yet. Steps, to land with D6.T1/T2/T3/T5:

1. **`extendTable` claim rule (carve-out from R5).** Walk the old and new static fields by byte offset.
   - A non-reserved old field must reappear with the same type, name and byte offset. Its field index may grow when an earlier run is split.
   - An old reserved field covering bytes `[o, o+N)` must be tiled exactly by new static fields: the first starts at `o`, the last ends at `o+N`, any static types, any names. A leftover piece may keep a `__reserved…` name.
   - New static fields may still be appended after the last old static field, and dynamic fields after the last dynamic field (R3). Otherwise the static length is unchanged.
2. **R7 check on full-record writes.** A claim keeps the static length, so the length check (D6.T2) can't catch a stale writer, which would write zeros over the claimed bytes.
   - `IStoreWrite` / `World` / `StoreSwitch`: add `setRecord(tableId, keyTuple, staticData, encodedLengths, dynamicData, FieldLayout fieldLayout)`. The World checks access, then the Store compares `fieldLayout` with the stored one and reverts with a new `Store_InvalidFieldLayout(expected, received)` on a mismatch.
   - `StoreCore`: the same comparison in front of the internal `setRecord(…, fieldLayout)` used by `_set`.
   - Tablegen: only tables that have a reserved field render the checked calls. Tables without one keep today's output byte for byte. The check costs one extra read of the `store:Tables` record per full-record write (2,100 gas cold, 100 warm).
3. **Gap: a 1:1 claim keeps the same FieldLayout.** A `FieldLayout` holds only lengths. Claiming `__reserved0: "bytes12"` as one `uint96` (or one `bytes12`) leaves it unchanged, so the stale writer passes the check and zeroes the new field. **Decided 2026-12-13: option A.** Item 2 above therefore takes and compares the value `Schema` (error `Store_InvalidValueSchema(expected, received)`), not the `FieldLayout`.
   - (A, chosen) Compare the value `Schema` instead of the `FieldLayout`. It costs the same, and it encodes types, so `bytes12` → `uint96` is caught. `extendTable` then rejects a claim that leaves the value `Schema` unchanged (a `bytesN` → `bytesN` rename).
   - (B) Keep the `FieldLayout` check and have `extendTable` reject any claim that leaves the `FieldLayout` unchanged. This forbids claiming a whole run as one field.
4. **Per-field writes stay byte-correct.** Generated static setters and getters pass their compiled `FieldLayout`, and offsets come from it. A stale setter still hits the right bytes after a split. Hand-written `setField` / `getField` calls without a layout read the stored layout and use the new indices, so they are unsafe across a split.
5. **Indexer and client.** The claim rewrites the `store:Tables` record, so decoders re-key the record from its raw bytes. The claimed bytes are zero, because only generated full-record writes ever touched them, so the backfill is a re-decode (D6.3, D6.4). A raw `spliceStaticData` from hand-written code could break this, as with R4.
6. **Deploy CLI (D6.T3).** `ensureTables` sees a reserved entry replaced by typed fields at the same offset and calls `extendTable` instead of throwing.
7. **Tests (D6.T5).** Cover claims at the start, middle and end; a split; a partial claim that leaves a remainder; rejection of a tiling that doesn't line up; rejection of a claim on a non-reserved field; a stale full-record writer reverting.
