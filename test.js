/*!
 * @tobydeieso/BinaryData - Tests
 * Copyright (C) 2023  Toby De Ieso
 *
 * Run with `npm test` (or `node --test test.js`).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import BinaryData from './index.js';


/**
 * Asserts the main read-outs of a BinaryData instance.
 * @param {BinaryData} data
 * @param {Object} expected
 * @param {string} expected.bits - expected `get()` result
 * @param {string} [expected.hex] - expected `getHex()` result
 * @param {number} [expected.decimal] - expected `getDecimal()` result
 * @param {number} [expected.signed] - expected `getSignedDecimal()` result
 */
function check(data, { bits, hex, decimal, signed }) {
  assert.equal(data.getString(), bits);
  assert.equal(String(data), bits);
  assert.equal(data.getPrecision(), bits.length);
  assert.deepEqual(data.getArray(), [...bits].map(Number));
  if (hex !== undefined) { assert.equal(data.getHex(), hex); }
  if (decimal !== undefined) { assert.equal(data.getDecimal(), decimal); }
  if (signed !== undefined) { assert.equal(data.getSignedDecimal(), signed); }
}


describe('Input conversion', () => {
  it('decimal', () => {
    const data = new BinaryData(20862);
    check(data, { bits: '0101000101111110', hex: '0x517E', decimal: 20862, signed: 20862 });
    assert.equal(data.getConversionType(), 'decimal');
  });

  it('negative decimal (two\'s complement at 16 bits)', () => {
    check(new BinaryData(-20862), { bits: '1010111010000010', hex: '0xAE82', decimal: 44674, signed: -20862 });
  });

  it('hex string', () => {
    const data = new BinaryData('0x517E');
    check(data, { bits: '0101000101111110', hex: '0x517E', decimal: 20862, signed: 20862 });
    assert.equal(data.getHex(true), '517E');
    assert.equal(data.getConversionType(), 'hexString');
  });

  it('binary string', () => {
    const data = new BinaryData('101100001');
    check(data, { bits: '000101100001', hex: '0x161', decimal: 353, signed: 353 });
    assert.equal(data.getConversionType(), 'binaryString');
  });

  it('binary array', () => {
    const data = new BinaryData([1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0]);
    check(data, { bits: '0001000010100000', hex: '0x10A0', decimal: 4256, signed: 4256 });
    assert.equal(data.getConversionType(), 'binaryArray');
  });

  it('BigInt', () => {
    const data = new BinaryData(2n ** 64n - 1n);
    assert.equal(data.getPrecision(), 64);
    assert.equal(data.getConversionType(), 'bigint');
    assert.equal(data.getBigInt(), 2n ** 64n - 1n);
    assert.equal(data.getSignedBigInt(), -1n);
  });

  it('safe integers above 32 bits', () => {
    const data = new BinaryData(Number.MAX_SAFE_INTEGER);
    assert.equal(data.getHex(), '0x1FFFFFFFFFFFFF');
    assert.equal(data.getDecimal(), Number.MAX_SAFE_INTEGER);
  });

  it('negative BigInt', () => {
    const data = new BinaryData(-(2n ** 63n));
    assert.equal(data.getHex(), '0x8000000000000000');
    assert.equal(data.getSignedBigInt(), -(2n ** 63n));
  });

  it('getRaw returns the input, and input arrays are not modified', () => {
    const input = [1, 0, 1];
    const data = new BinaryData(input);
    assert.deepEqual(input, [1, 0, 1]);
    assert.deepEqual(data.getRaw(), [1, 0, 1]);
    assert.notEqual(data.getRaw(), input);
  });
});


describe('Two\'s complement', () => {
  it('negative numbers use the smallest width that holds them', () => {
    for (const [n, bits] of [[-1, '1111'], [-8, '1000'], [-9, '11110111'], [-128, '10000000'], [-129, '111101111111']]) {
      check(new BinaryData(n), { bits, signed: n });
    }
  });

  it('the precision argument sign-extends negative numbers and zero-pads the rest', () => {
    const negative = new BinaryData(-2, 16);
    assert.equal(negative.getHex(), '0xFFFE');
    assert.equal(negative.getSignedDecimal(), -2);
    assert.equal(new BinaryData(2, 16).getHex(), '0x0002');
    assert.equal(new BinaryData(-1, 40).getHex(), '0xFFFFFFFFFF');
  });

  it('getSignedDecimal reads the top bit as the sign', () => {
    assert.equal(new BinaryData('0xFF').getSignedDecimal(), -1);
    assert.equal(new BinaryData('0x7F').getSignedDecimal(), 127);
    assert.equal(new BinaryData('0x80000000').getSignedDecimal(), -2147483648);
  });

  it('getSignedDecimal does not change the stored value', () => {
    const data = new BinaryData(-20862);
    assert.equal(data.getSignedDecimal(), -20862);
    assert.equal(data.getString(), '1010111010000010');
    assert.equal(data.getSignedDecimal(), -20862);
  });
});


describe('Bitwise operations', () => {
  it('and', () => {
    const data = new BinaryData(13);
    check(data, { bits: '1101', hex: '0xD', decimal: 13 });
    assert.equal(data.and(11).getString(), '1001');
  });

  it('not', () => {
    const data = new BinaryData(1);
    check(data, { bits: '0001', hex: '0x1', decimal: 1 });
    assert.equal(data.not().getString(), '1110');
  });

  it('or', () => {
    const data = new BinaryData(1);
    assert.equal(data.or(2).getString(), '0011');
  });

  it('xor', () => {
    const data = new BinaryData(5);
    assert.equal(data.xor(3).getString(), '0110');
  });

  it('keep the instance precision, type and raw value', () => {
    const data = new BinaryData('0x00FF');
    assert.equal(data.and(0).getString(), '0000000000000000');
    data.set('0x0F');
    assert.equal(data.or('0xFFF0').getString(), '11111111'); // argument cut down to 8 bits
    data.set('0x00');
    assert.equal(data.xor(-1).getString(), '11111111'); // -1 is all ones at any width
    assert.equal(data.getConversionType(), 'hexString');
    assert.equal(data.getRaw(), '0x00');
  });

  it('accept hex strings, arrays and BigInt', () => {
    const data = new BinaryData(0xBEEF);
    assert.equal(data.and('0x0FF0').getString(), '0000111011100000');
    assert.equal(data.or([1, 1, 1, 1]).getString(), '0000111011101111');
    assert.equal(data.xor(0xFFFFn).getString(), '1111000100010000');
  });

  it('32-bit results stay unsigned', () => {
    const data = new BinaryData(0xDEADBEEF);
    assert.equal(data.or(0x10).getString(), '11011110101011011011111011111111');
    assert.equal(data.getDecimal(), 0xDEADBEFF);
  });
});


describe('Binary modifications', () => {
  it('setBit', () => {
    const data = new BinaryData(20862);
    assert.equal(data.setBit(7, true), data);
    check(data, { bits: '0101000111111110', hex: '0x51FE', decimal: 20990 });
    data.setBit(7, false);
    assert.equal(data.getDecimal(), 20862);
  });

  it('leftAdd', () => {
    const data = new BinaryData(20862);
    assert.equal(data.leftAdd(11), data);
    check(data, { bits: '10110101000101111110', hex: '0xB517E', decimal: 741758 });
  });

  it('rightAdd', () => {
    const data = new BinaryData(20862);
    assert.equal(data.rightAdd(11), data);
    check(data, { bits: '01010001011111101011', hex: '0x517EB', decimal: 333803 });
  });

  it('leftShift', () => {
    const data = new BinaryData(20862);
    assert.equal(data.leftShift(2), data);
    check(data, { bits: '0100010111111000', hex: '0x45F8', decimal: 17912 });
  });

  it('rightShift', () => {
    const data = new BinaryData(20862);
    assert.equal(data.rightShift(5), data);
    check(data, { bits: '0000001010001011', hex: '0x028B', decimal: 651 });
  });

  it('shifting by the precision or more clears every bit', () => {
    assert.equal(new BinaryData('0xF').rightShift(100).getString(), '0000');
    assert.equal(new BinaryData('0xF').leftShift(4).getString(), '0000');
  });
});


describe('Values wider than 32 bits', () => {
  it('add, shift and invert', () => {
    const data = new BinaryData('0x0123456789ABCDEF');
    assert.equal(data.getPrecision(), 64);
    assert.equal(data.getHex(), '0x0123456789ABCDEF');
    data.rightAdd('0xF');
    assert.equal(data.getHex(), '0x0123456789ABCDEFF');
    data.leftShift(4);
    assert.equal(data.getHex(), '0x123456789ABCDEFF0');
    data.not();
    assert.equal(data.getHex(), '0xEDCBA98765432100F');
    assert.equal(data.getBigInt(), 0xEDCBA98765432100Fn);
    assert.equal(data.getArray().length, 68);
  });

  it('precision and shifts are not capped at 32', () => {
    const data = new BinaryData(1, 64);
    assert.equal(data.getPrecision(), 64);
    data.leftShift(63);
    assert.equal(data.getHex(), '0x8000000000000000');
    data.rightShift(40);
    assert.equal(data.getHex(), '0x0000000000800000');
    data.leftShift(64);
    assert.equal(data.getBigInt(), 0n);
    assert.equal(data.getString(), '0'.repeat(64));
  });
});


describe('Error handling', () => {
  it('set rejects invalid input and leaves the instance unchanged', () => {
    const data = new BinaryData('0');
    assert.throws(() => data.set({}), TypeError);
    assert.throws(() => data.set(null), TypeError);
    assert.throws(() => new BinaryData(), TypeError);
    assert.throws(() => data.set('01101031'), RangeError);
    assert.throws(() => data.set([1, 2, 0, 1, 0, 1]), RangeError);
    assert.throws(() => data.set('0x34L1'), RangeError);
    assert.throws(() => data.set(NaN), RangeError);
    assert.throws(() => data.set(1.5), RangeError);
    assert.throws(() => data.set(2 ** 53), RangeError);
    assert.throws(() => data.set(1, '8'), TypeError);
    assert.throws(() => data.set(1, -4), RangeError);
    assert.equal(data.getString(), '0000');
    assert.equal(data.getConversionType(), 'binaryString');
  });

  it('setBit rejects bad arguments', () => {
    const data = new BinaryData(1);
    assert.throws(() => data.setBit(4, true), RangeError);
    assert.throws(() => data.setBit(-1, true), RangeError);
    assert.throws(() => data.setBit('1', true), TypeError);
    assert.throws(() => data.setBit(1, 1), TypeError);
    assert.equal(data.getString(), '0001');
  });

  it('leftAdd / rightAdd reject invalid input', () => {
    const data = new BinaryData(1);
    assert.throws(() => data.leftAdd('012'), RangeError);
    assert.throws(() => data.rightAdd({}), TypeError);
    assert.equal(data.getString(), '0001');
  });

  it('bitwise operations reject invalid input', () => {
    const data = new BinaryData(1);
    assert.throws(() => data.and({}), TypeError);
    assert.throws(() => data.or(1.5), RangeError);
    assert.throws(() => data.xor('102'), RangeError);
    assert.equal(data.getString(), '0001');
  });

  it('shift offsets are validated', () => {
    const data = new BinaryData('0xF');
    assert.throws(() => data.leftShift(-1), RangeError);
    assert.throws(() => data.rightShift(1.5), RangeError);
    assert.throws(() => data.rightShift('1'), TypeError);
    assert.equal(data.getString(), '1111');
  });

  it('getLength and get have been removed', () => {
    assert.equal(new BinaryData(1).getLength, undefined);
    assert.equal(new BinaryData(1).get, undefined);
  });
});


describe('Chaining and string conversion', () => {
  it('value-changing methods return the instance', () => {
    const data = new BinaryData(0);
    assert.equal(data.set(5), data);
    for (const call of [d => d.and(1), d => d.or(1), d => d.xor(1), d => d.not(), d => d.setBit(0, true),
      d => d.leftAdd('0'), d => d.rightAdd('0'), d => d.leftShift(1), d => d.rightShift(1)]) {
      assert.equal(call(data), data);
    }
  });

  it('calls can be chained', () => {
    assert.equal(new BinaryData(0).set(5).leftShift(2).getHex(), '0x4');
    assert.equal(new BinaryData('0x0F').not().xor('0xFF').or(1).getString(), '00001111');
  });

  it('toString and template strings give the binary string', () => {
    const data = new BinaryData('0x5D');
    assert.equal(data.toString(), '01011101');
    assert.equal(`${data}`, '01011101');
    assert.equal(String(data), '01011101');
  });
});
