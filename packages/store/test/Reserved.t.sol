// SPDX-License-Identifier: MIT
pragma solidity >=0.8.24;

import { Test } from "forge-std/Test.sol";
import { StoreCore } from "../src/StoreCore.sol";
import { StoreMock } from "../test/StoreMock.sol";
import { FieldLayout, FieldLayoutLib } from "../src/FieldLayout.sol";
import { Schema, SchemaType } from "../src/Schema.sol";
import { EncodedLengths, EncodedLengthsLib } from "../src/EncodedLengths.sol";

import { Reserved, ReservedData, ReservedSingle } from "./codegen/index.sol";

/**
 * Reserved fields (fields named `__reserved*`): they occupy static bytes and are part of the
 * registered FieldLayout and value schema, but get no accessors and are always encoded as zeros.
 *
 * Reserved: key | __reservedStart bytes4 | a uint32 | __reservedMid bytes12 | b uint64 | flag bool | __reservedEnd bytes3 | s string
 * static byte offsets:  0                  4          8                      20         28          29                     (32 total)
 */
contract ReservedTest is Test, StoreMock {
  bytes32 constant key = keccak256("key");

  uint32 constant A = 0x11223344;
  uint64 constant B = 0x0102030405060708;

  // __reservedStart (4) | a (4) | __reservedMid (12) | b (8) | flag (1) | __reservedEnd (3)
  bytes constant EXPECTED_STATIC_DATA = hex"00000000_11223344_000000000000000000000000_0102030405060708_01_000000";

  function setUp() public {
    Reserved._register();
    ReservedSingle._register();
  }

  function _keyTuple() internal pure returns (bytes32[] memory keyTuple) {
    keyTuple = new bytes32[](1);
    keyTuple[0] = key;
  }

  function _staticData() internal view returns (bytes memory staticData) {
    (staticData, , ) = StoreCore.getRecord(Reserved._tableId, _keyTuple(), Reserved._fieldLayout);
  }

  function testFieldLayoutIncludesReservedBytes() public view {
    uint256[] memory staticLengths = new uint256[](6);
    staticLengths[0] = 4; // __reservedStart
    staticLengths[1] = 4; // a
    staticLengths[2] = 12; // __reservedMid
    staticLengths[3] = 8; // b
    staticLengths[4] = 1; // flag
    staticLengths[5] = 3; // __reservedEnd
    FieldLayout expected = FieldLayoutLib.encode(staticLengths, 1);

    assertEq(FieldLayout.unwrap(Reserved._fieldLayout), FieldLayout.unwrap(expected));
    assertEq(
      FieldLayout.unwrap(Reserved._fieldLayout),
      hex"0020060104040c08010300000000000000000000000000000000000000000000"
    );
    assertEq(Reserved._fieldLayout.staticDataLength(), 32);
    assertEq(Reserved._fieldLayout.numStaticFields(), 6);
    assertEq(Reserved._fieldLayout.numDynamicFields(), 1);

    // The registered layout is the compiled layout
    assertEq(
      FieldLayout.unwrap(StoreCore.getFieldLayout(Reserved._tableId)),
      FieldLayout.unwrap(Reserved._fieldLayout)
    );
  }

  function testValueSchemaIncludesReservedFields() public view {
    Schema valueSchema = Reserved._valueSchema;
    assertEq(valueSchema.numStaticFields(), 6);
    assertEq(valueSchema.numDynamicFields(), 1);
    assertEq(uint8(valueSchema.atIndex(0)), uint8(SchemaType.BYTES4));
    assertEq(uint8(valueSchema.atIndex(1)), uint8(SchemaType.UINT32));
    assertEq(uint8(valueSchema.atIndex(2)), uint8(SchemaType.BYTES12));
    assertEq(uint8(valueSchema.atIndex(3)), uint8(SchemaType.UINT64));
    assertEq(uint8(valueSchema.atIndex(4)), uint8(SchemaType.BOOL));
    assertEq(uint8(valueSchema.atIndex(5)), uint8(SchemaType.BYTES3));
    assertEq(uint8(valueSchema.atIndex(6)), uint8(SchemaType.STRING));

    assertEq(Schema.unwrap(StoreCore.getValueSchema(Reserved._tableId)), Schema.unwrap(valueSchema));
  }

  function testFieldNamesIncludeReservedFields() public pure {
    string[] memory fieldNames = Reserved.getFieldNames();
    assertEq(fieldNames.length, 7);
    assertEq(fieldNames[0], "__reservedStart");
    assertEq(fieldNames[1], "a");
    assertEq(fieldNames[2], "__reservedMid");
    assertEq(fieldNames[3], "b");
    assertEq(fieldNames[4], "flag");
    assertEq(fieldNames[5], "__reservedEnd");
    assertEq(fieldNames[6], "s");
  }

  function testEncodeWritesZerosInReservedBytes() public pure {
    assertEq(Reserved.encodeStatic(A, B, true), EXPECTED_STATIC_DATA);

    (bytes memory staticData, EncodedLengths encodedLengths, bytes memory dynamicData) = Reserved.encode(
      A,
      B,
      true,
      "hi"
    );
    assertEq(staticData, EXPECTED_STATIC_DATA);
    assertEq(EncodedLengths.unwrap(encodedLengths), EncodedLengths.unwrap(EncodedLengthsLib.pack(2)));
    assertEq(dynamicData, bytes("hi"));
  }

  function testSetRecordBytesAndRoundTrip() public {
    Reserved.set(key, A, B, true, "hi");

    (bytes memory staticData, EncodedLengths encodedLengths, bytes memory dynamicData) = StoreCore.getRecord(
      Reserved._tableId,
      _keyTuple(),
      Reserved._fieldLayout
    );
    assertEq(staticData, EXPECTED_STATIC_DATA);
    assertEq(EncodedLengths.unwrap(encodedLengths), EncodedLengths.unwrap(EncodedLengthsLib.pack(2)));
    assertEq(dynamicData, bytes("hi"));

    ReservedData memory data = Reserved.get(key);
    assertEq(data.a, A);
    assertEq(data.b, B);
    assertEq(data.flag, true);
    assertEq(data.s, "hi");

    assertEq(Reserved.getA(key), A);
    assertEq(Reserved.getB(key), B);
    assertEq(Reserved.getFlag(key), true);
    assertEq(Reserved.getS(key), "hi");
  }

  function testSetRecordFromStructInternal() public {
    Reserved._set(key, ReservedData({ a: A, b: B, flag: true, s: "hi" }));
    assertEq(_staticData(), EXPECTED_STATIC_DATA);

    ReservedData memory data = Reserved._get(key);
    assertEq(data.a, A);
    assertEq(data.b, B);
    assertEq(data.flag, true);
    assertEq(data.s, "hi");
  }

  function testFieldSettersSkipReservedBytes() public {
    Reserved.setA(key, A);
    Reserved.setB(key, B);
    Reserved.setFlag(key, true);
    Reserved.setS(key, "hi");
    assertEq(_staticData(), EXPECTED_STATIC_DATA);
    assertEq(Reserved.getS(key), "hi");
  }

  function testDecodeIgnoresReservedBytes() public {
    // A raw splice (not generated code) puts junk in every reserved run
    Reserved.set(key, A, B, true, "hi");
    StoreCore.spliceStaticData(Reserved._tableId, _keyTuple(), 0, hex"ffffffff");
    StoreCore.spliceStaticData(Reserved._tableId, _keyTuple(), 8, hex"ffffffffffffffffffffffff");
    StoreCore.spliceStaticData(Reserved._tableId, _keyTuple(), 29, hex"ffffff");

    // Typed reads are unaffected
    ReservedData memory data = Reserved.get(key);
    assertEq(data.a, A);
    assertEq(data.b, B);
    assertEq(data.flag, true);
    assertEq(Reserved.getA(key), A);
    assertEq(Reserved.getB(key), B);

    // A full-record write from generated code zeroes the reserved bytes again
    Reserved.set(key, A, B, true, "hi");
    assertEq(_staticData(), EXPECTED_STATIC_DATA);
  }

  function testSingleVisibleFieldWithReservedTail() public {
    ReservedSingle.set(key, A);
    assertEq(ReservedSingle.get(key), A);
    assertEq(ReservedSingle.getValue(key), A);

    (bytes memory staticData, , ) = StoreCore.getRecord(
      ReservedSingle._tableId,
      _keyTuple(),
      ReservedSingle._fieldLayout
    );
    assertEq(staticData, abi.encodePacked(A, bytes28(0)));
    assertEq(ReservedSingle._fieldLayout.staticDataLength(), 32);
    assertEq(ReservedSingle._fieldLayout.numStaticFields(), 2);
  }
}
