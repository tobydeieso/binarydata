/*!
 * @tobydeieso/BinaryData
 * Copyright (C) 2023  Toby De Ieso
 */


/**
 * A binary number represented in string format, containing only the characters 1 and 0.
 * @typedef {string} binaryString
 * @example
 * '1001101' // The decimal value of 77
 */

/**
 * A binary number represented in string format, containing only the characters 0-9 and A-F.
 * @typedef {string} hexString
 * @example
 * '0x4D' // The decimal value of 77
 */

/**
 * A binary number represented as an array of numbers with either the value of 1 or 0.
 * @typedef {number[]} binaryArray
 * @example
 * [1, 1, 0, 1, 0, 0, 1] // The decimal value of 77
 */

/**
 * An integer number value. Decimal input can be any safe integer (from -(2^53 - 1) to 2^53 - 1);
 * negative values are stored in two's complement. Use a BigInt for anything larger.
 * @typedef {number} decimal
 */

/**
 * Any of the accepted input types.
 * @typedef {decimal|bigint|hexString|binaryString|binaryArray} binaryInput
 */


/**
 * Toby De Ieso's BinaryData Module
 * @module @tobydeieso/binarydata
 */

/**
 * A custom binary data type. The value is stored as a single unsigned integer plus a bit
 * precision (the bit length, always a multiple of 4). Values of up to 32 bits are held in a plain
 * Number; wider values are held in a BigInt, so there is no upper limit on the precision.
 *
 * All operations work at the precision of the instance. Negative numbers are stored in two's
 * complement at that precision. Invalid input throws a `TypeError` (wrong type) or a `RangeError`
 * (right type, invalid value); the instance is left unchanged when that happens.
 */
class BinaryData {

  /**
   * A prefix that signifies a text string contains a hexadecimal value.
   * @type {string}
   * @static
   */
  static #hexPrefix = '0x';

  /**
   * The widest value held in a Number; anything wider is held in a BigInt.
   * @type {number}
   * @static
   */
  static #numberBits = 32;

  /**
   * Valid binary and hexadecimal digit patterns (prefix removed).
   * @static
   */
  static #binaryPattern = /^[01]*$/;
  static #hexPattern = /^[0-9A-Fa-f]*$/;

  /**
   * Scratch output of the internal parser (avoids allocating a result object per call).
   * @static
   */
  static #parsedValue = 0;
  static #parsedPrecision = 0;
  static #parsedNegative = false;
  static #parsedType = '';

  /**
   * Bit masks (as Int32) and powers of two for precisions 0-32. Table lookups are much faster
   * than computing `2 ** precision` at run time.
   * @static
   */
  static #masks = Array.from({ length: 33 }, (_, i) => (2 ** i - 1) | 0);
  static #powers = Array.from({ length: 33 }, (_, i) => 2 ** i);

  /**
   * Lookup tables for building strings from values up to 32 bits: one nibble (4 bits) and one byte
   * (8 bits) at a time. Much faster than `Number.prototype.toString(2|16)` plus `padStart`.
   * @static
   */
  static #hexDigits = '0123456789ABCDEF';
  static #nibbleBinary = Array.from({ length: 16 }, (_, i) => i.toString(2).padStart(4, '0'));
  static #byteBinary = Array.from({ length: 256 }, (_, i) => i.toString(2).padStart(8, '0'));
  static #byteHex = Array.from({ length: 256 }, (_, i) => i.toString(16).toUpperCase().padStart(2, '0'));

  /**
   * A copy of the raw data passed into the constructor or the last `set` call.
   * @type {binaryInput}
   */
  #_raw;

  /**
   * The detected type of the data passed into the constructor or the last `set` call:
   * 'decimal', 'bigint', 'hexString', 'binaryString' or 'binaryArray'.
   * @type {string}
   */
  #_type;

  /**
   * The stored value as an unsigned integer: a Number when `#_precision <= 32`, otherwise a BigInt.
   * @type {number|bigint}
   */
  #_value = 0;

  /**
   * The bit length of the stored value (always a multiple of 4).
   * @type {number}
   */
  #_precision = 0;


  //////////////////
  // External API //
  //////////////////

  /**
   * Creates a new BinaryData object
   * @param {binaryInput} data
   * @param {number} [precision] - minimum bit length, rounded up to a multiple of 4.
   * @throws {TypeError|RangeError} If the data or precision is invalid.
   */
  constructor(data, precision) {
    this.set(data, precision);
  }


  /**
   * Replaces the stored value.
   *
   * The precision is the bit length of the input rounded up to the nearest 4 bits. Leading zeros in
   * strings and arrays are kept. A negative number or BigInt gets the smallest precision that holds
   * it in two's complement (e.g. `-1` is `'1111'`, `-9` is `'11110111'`).
   *
   * The optional `precision` argument widens the value to at least that many bits (rounded up to a
   * multiple of 4): negative numbers are sign-extended, everything else is padded with zeros. It
   * never truncates.
   * @param {binaryInput} data
   * @param {number} [precision]
   * @returns {BinaryData} The instance, so calls can be chained.
   * @throws {TypeError|RangeError} If the data or precision is invalid. The instance is unchanged.
   */
  set(data, precision) {
    BinaryData.#parse(data);
    let value = BinaryData.#parsedValue;
    let bits = BinaryData.#parsedPrecision;

    if (precision !== undefined) {
      if (typeof precision !== 'number') {
        throw new TypeError(`precision must be a number (got ${typeof precision})`);
      }
      if (!Number.isInteger(precision) || precision < 0) {
        throw new RangeError(`precision must be a non-negative integer (got ${precision})`);
      }
      precision = Math.ceil(precision / 4) * 4;
      if (precision > bits) {
        value = BinaryData.#parsedNegative
          ? BinaryData.#truncate(data, precision)       // sign-extend
          : BinaryData.#truncate(value, precision);     // zero-extend (and switch to BigInt if needed)
        bits = precision;
      }
    }

    this.#_raw = Array.isArray(data) ? data.slice() : data;
    this.#_type = BinaryData.#parsedType;
    this.#_value = value;
    this.#_precision = bits;
    return this;
  }


  /**
   * Returns the bit length of the value stored
   * @returns {number}
   */
  getPrecision() {
    return this.#_precision;
  }


  /**
   * Returns the raw data that was passed in when the instance was created OR when the `set` method was called.
   * @returns {binaryInput}
   */
  getRaw() {
    return this.#_raw;
  }


  /**
   * Returns the type detected for the data passed in when the instance was created OR when the
   * `set` method was called: 'decimal', 'bigint', 'hexString', 'binaryString' or 'binaryArray'.
   * @returns {string}
   */
  getConversionType() {
    return this.#_type;
  }


  /**
   * Returns the binaryString representation of the data stored within the BinaryData instance.
   * Called automatically by `String(data)` and template strings.
   * @returns {binaryString}
   */
  toString() {
    return this.getString();
  }


  /**
   * Returns the binaryString representation of the data stored within the BinaryData instance,
   * padded with leading zeros to the full precision.
   * @returns {binaryString}
   */
  getString() {
    const precision = this.#_precision;
    const value = this.#_value;
    if (typeof value !== 'number') { return value.toString(2).padStart(precision, '0'); }

    // Odd nibble (precision not a multiple of 8) first, then whole bytes.
    const bytes = BinaryData.#byteBinary;
    let str = (precision & 4) ? BinaryData.#nibbleBinary[(value >>> (precision - 4)) & 15] : '';
    for (let shift = (precision & ~7) - 8; shift >= 0; shift -= 8) {
      str += bytes[(value >>> shift) & 255];
    }
    return str;
  }


  /**
   * Returns the value as a new binaryArray (most significant bit first).
   * @returns {binaryArray}
   */
  getArray() {
    const precision = this.#_precision;
    const bits = new Array(precision);
    if (typeof this.#_value === 'number') {
      const value = this.#_value;
      for (let i = 0; i < precision; i++) {
        bits[i] = (value >>> (precision - 1 - i)) & 1;
      }
    } else {
      const str = this.getString();
      for (let i = 0; i < precision; i++) {
        bits[i] = str.charCodeAt(i) - 48;
      }
    }
    return bits;
  }


  /**
   * Returns the hexString reprsentation of the data stored within the BinaryData instance.
   * This can be with or without the hexadecimal string prefix of `0x`.
   * @param {boolean} [removePrefix=false]
   * @returns {hexString}
   */
  getHex(removePrefix) {
    const prefix = removePrefix ? '' : BinaryData.#hexPrefix;
    const precision = this.#_precision;
    const value = this.#_value;
    if (typeof value !== 'number') { return prefix + value.toString(16).toUpperCase().padStart(precision >> 2, '0'); }

    const bytes = BinaryData.#byteHex;
    let str = (precision & 4) ? prefix + BinaryData.#hexDigits[(value >>> (precision - 4)) & 15] : prefix;
    for (let shift = (precision & ~7) - 8; shift >= 0; shift -= 8) {
      str += bytes[(value >>> shift) & 255];
    }
    return str;
  }


  /**
   * Returns the unsigned decimal value of the data stored within the BinaryData instance.
   * Values above 2^53 are rounded to the nearest Number; use `getBigInt` for the exact value.
   * @returns {decimal}
   */
  getDecimal() {
    const value = this.#_value;
    return typeof value === 'number' ? value : Number(value);
  }


  /**
   * Returns the signed decimal value, reading the stored bits as a two's complement number at the
   * instance precision (e.g. `'1111'` is -1, `'0111'` is 7). Use `getSignedBigInt` for values
   * outside the safe integer range.
   * @returns {decimal}
   */
  getSignedDecimal() {
    const precision = this.#_precision;
    const value = this.#_value;
    if (typeof value === 'number') {
      if (precision === 0) { return 0; }
      return value >= BinaryData.#powers[precision - 1] ? value - BinaryData.#powers[precision] : value;
    }
    return Number(BigInt.asIntN(precision, value));
  }


  /**
   * Returns the exact unsigned value as a BigInt.
   * @returns {bigint}
   */
  getBigInt() {
    return BigInt(this.#_value);
  }


  /**
   * Returns the exact signed (two's complement) value as a BigInt.
   * @returns {bigint}
   */
  getSignedBigInt() {
    return BigInt.asIntN(this.#_precision, BigInt(this.#_value));
  }
  

  ////////////////////////
  // Bitwise Operations //
  ////////////////////////

  /**
   * AND each bit with the matching bit of `data`, keeping the instance precision. `data` is
   * truncated to the instance precision; negative numbers are taken in two's complement.
   * @param {binaryInput} data
   * @returns {BinaryData} The instance, so calls can be chained.
   * @throws {TypeError|RangeError} If `data` is invalid.
   */
  and(data) {
    return this.#bitwise(data, 0);
  }


  /**
   * NOT method inverts every bit within the instance precision.
   * @returns {BinaryData} The instance, so calls can be chained.
   */
  not() {
    const precision = this.#_precision;
    if (typeof this.#_value === 'number') {
      this.#_value = (~this.#_value & BinaryData.#masks[precision]) >>> 0;
    } else {
      this.#_value = BigInt.asUintN(precision, ~this.#_value);
    }
    return this;
  }


  /**
   * OR each bit with the matching bit of `data`, keeping the instance precision. `data` is
   * truncated to the instance precision; negative numbers are taken in two's complement.
   * @param {binaryInput} data
   * @returns {BinaryData} The instance, so calls can be chained.
   * @throws {TypeError|RangeError} If `data` is invalid.
   */
  or(data) {
    return this.#bitwise(data, 1);
  }


  /**
   * XOR each bit with the matching bit of `data`, keeping the instance precision. `data` is
   * truncated to the instance precision; negative numbers are taken in two's complement.
   * @param {binaryInput} data
   * @returns {BinaryData} The instance, so calls can be chained.
   * @throws {TypeError|RangeError} If `data` is invalid.
   */
  xor(data) {
    return this.#bitwise(data, 2);
  }


  //////////////////////////
  // Binary Modifications //
  //////////////////////////

  /**
   * Set or clear a single bit, at an index from `0` (least significant bit) to `getPrecision() - 1`.
   * @param {number} index
   * @param {boolean} value 
   * @returns {BinaryData} The instance, so calls can be chained.
   * @throws {TypeError|RangeError} If the index or value is invalid.
   */
  setBit(index, value) {
    if (typeof index !== 'number') {
      throw new TypeError(`index must be a number (got ${typeof index})`);
    }
    if (typeof value !== 'boolean') {
      throw new TypeError(`value must be a boolean (got ${typeof value})`);
    }
    if (!Number.isInteger(index) || index < 0 || index >= this.#_precision) {
      throw new RangeError(`index must be an integer from 0 to ${this.#_precision - 1} (got ${index})`);
    }

    if (typeof this.#_value === 'number') {
      const bit = 1 << index;
      this.#_value = (value ? (this.#_value | bit) : (this.#_value & ~bit)) >>> 0;
    } else {
      const bit = 1n << BigInt(index);
      this.#_value = value ? (this.#_value | bit) : (this.#_value & ~bit);
    }
    return this;
  }


  /**
   * Add bits to the left (most significant end) of the value. `data` is converted exactly as
   * `set` would convert it, at its own precision.
   * @param {binaryInput} data 
   * @returns {BinaryData} The instance, so calls can be chained.
   * @throws {TypeError|RangeError} If `data` is invalid.
   */
  leftAdd(data) {
    BinaryData.#parse(data);
    const addValue = BinaryData.#parsedValue;
    const precision = this.#_precision;
    const newPrecision = precision + BinaryData.#parsedPrecision;

    if (newPrecision <= BinaryData.#numberBits) {
      this.#_value = addValue * BinaryData.#powers[precision] + this.#_value;
    } else {
      this.#_value = (BigInt(addValue) << BigInt(precision)) | BigInt(this.#_value);
    }
    this.#_precision = newPrecision;
    return this;
  }


  /**
   * Add bits to the right (least significant end) of the value. `data` is converted exactly as
   * `set` would convert it, at its own precision.
   * @param {binaryInput} data 
   * @returns {BinaryData} The instance, so calls can be chained.
   * @throws {TypeError|RangeError} If `data` is invalid.
   */
  rightAdd(data) {
    BinaryData.#parse(data);
    const addValue = BinaryData.#parsedValue;
    const addPrecision = BinaryData.#parsedPrecision;
    const newPrecision = this.#_precision + addPrecision;

    if (newPrecision <= BinaryData.#numberBits) {
      this.#_value = this.#_value * BinaryData.#powers[addPrecision] + addValue;
    } else {
      this.#_value = (BigInt(this.#_value) << BigInt(addPrecision)) | BigInt(addValue);
    }
    this.#_precision = newPrecision;
    return this;
  }


  /**
   * Shifts the value left by `offset` bits within the instance precision. Bits shifted out on the
   * left are discarded; zeros are shifted in from the right.
   * @param {number} offset - a non-negative integer (any size).
   * @returns {BinaryData} The instance, so calls can be chained.
   * @throws {TypeError|RangeError} If the offset is invalid.
   */
  leftShift(offset) {
    BinaryData.#checkOffset(offset);
    const precision = this.#_precision;
    if (offset >= precision) {
      this.#_value = precision > BinaryData.#numberBits ? 0n : 0;
    } else if (typeof this.#_value === 'number') {
      this.#_value = ((this.#_value << offset) & BinaryData.#masks[precision]) >>> 0;
    } else {
      this.#_value = BigInt.asUintN(precision, this.#_value << BigInt(offset));
    }
    return this;
  }


  /**
   * Shifts the value right by `offset` bits within the instance precision. Bits shifted out on the
   * right are discarded; zeros are shifted in from the left.
   * @param {number} offset - a non-negative integer (any size).
   * @returns {BinaryData} The instance, so calls can be chained.
   * @throws {TypeError|RangeError} If the offset is invalid.
   */
  rightShift(offset) {
    BinaryData.#checkOffset(offset);
    const precision = this.#_precision;
    if (offset >= precision) {
      this.#_value = precision > BinaryData.#numberBits ? 0n : 0;
    } else if (typeof this.#_value === 'number') {
      this.#_value = this.#_value >>> offset;
    } else {
      this.#_value = this.#_value >> BigInt(offset);
    }
    return this;
  }


  //////////////
  // Internal //
  //////////////

  /**
   * Shared body of `and`, `or` and `xor`.
   * @private
   * @param {binaryInput} data
   * @param {number} op - 0 = AND, 1 = OR, 2 = XOR
   * @returns {BinaryData} The instance, so calls can be chained.
   */
  #bitwise(data, op) {
    const precision = this.#_precision;
    let other;
    if (typeof data === 'number') {
      if (!Number.isInteger(data)) {
        throw new RangeError(`Invalid decimal number, must be an integer (input: ${data})`);
      }
      other = BinaryData.#truncate(data, precision);
    } else if (typeof data === 'bigint') {
      other = BinaryData.#truncate(data, precision);
    } else {
      BinaryData.#parse(data);
      other = BinaryData.#truncate(BinaryData.#parsedValue, precision);
    }

    const value = this.#_value;
    if (typeof value === 'number') {
      this.#_value = (op === 0 ? (value & other) : op === 1 ? (value | other) : (value ^ other)) >>> 0;
    } else {
      this.#_value = op === 0 ? (value & other) : op === 1 ? (value | other) : (value ^ other);
    }
    return this;
  }

  /**
   * Reduces an integer (Number or BigInt, may be negative) to its low `precision` bits, unsigned,
   * returned as a Number when `precision <= 32` and a BigInt otherwise.
   * @private
   * @param {number|bigint} value
   * @param {number} precision
   * @returns {number|bigint}
   */
  static #truncate(value, precision) {
    if (precision <= BinaryData.#numberBits) {
      if (typeof value === 'bigint') { return Number(BigInt.asUintN(precision, value)); }
      // ToInt32 keeps the low 32 bits of any integer Number (negatives included).
      return (value & BinaryData.#masks[precision]) >>> 0;
    }
    return BigInt.asUintN(precision, BigInt(value));
  }

  /**
   * @private
   * @param {*} offset
   */
  static #checkOffset(offset) {
    if (typeof offset !== 'number') {
      throw new TypeError(`Shift offset must be a number (got ${typeof offset})`);
    }
    if (!Number.isInteger(offset) || offset < 0) {
      throw new RangeError(`Shift offset must be a non-negative integer (got ${offset})`);
    }
  }

  /**
   * Number of bits needed for a non-negative integer (0 for 0).
   * @private
   * @param {number|bigint} value
   * @returns {number}
   */
  static #bitLength(value) {
    if (typeof value === 'bigint') { return value === 0n ? 0 : value.toString(2).length; }
    if (value <= 0xFFFFFFFF) { return 32 - Math.clz32(value); }
    return 64 - Math.clz32(Math.floor(value / 0x100000000));
  }

  /**
   * Parses any supported input into `#parsedValue` / `#parsedPrecision` / `#parsedNegative`.
   * @private
   * @param {*} data
   * @throws {TypeError|RangeError}
   */
  static #parse(data) {
    BinaryData.#parsedNegative = false;
    switch (typeof data) {
      case 'number':
        if (!Number.isSafeInteger(data)) {
          throw new RangeError(`Invalid decimal number, must be a safe integer; use a BigInt for larger values (input: ${data})`);
        }
        BinaryData.#parsedType = 'decimal';
        BinaryData.#parseInteger(data, data < 0);
        return;
      case 'bigint':
        BinaryData.#parsedType = 'bigint';
        BinaryData.#parseInteger(data, data < 0n);
        return;
      case 'string': {
        const str = data.trim();
        if (str.startsWith(BinaryData.#hexPrefix)) {
          BinaryData.#parsedType = 'hexString';
          if (!BinaryData.#parseHex(str.slice(2))) {
            throw new RangeError(`Invalid hexadecimal string (input: ${data})`);
          }
        } else {
          BinaryData.#parsedType = 'binaryString';
          if (!BinaryData.#parseBinaryString(str)) {
            throw new RangeError(`Invalid binary string (input: ${data})`);
          }
        }
        return;
      }
      default:
        if (Array.isArray(data)) {
          BinaryData.#parsedType = 'binaryArray';
          if (!BinaryData.#parseBinaryArray(data)) {
            throw new RangeError(`Invalid binary array, elements must be the numbers 0 or 1 (input: ${data})`);
          }
          return;
        }
        throw new TypeError(`Invalid data type, must be a number, bigint, string or array (type: ${data === null ? 'null' : typeof data})`);
    }
  }

  /**
   * @private
   * @param {number|bigint} data
   * @param {boolean} negative
   */
  static #parseInteger(data, negative) {
    // Positive: unsigned bit length. Negative: smallest two's complement width, i.e. the bit
    // length of (-data - 1) plus a sign bit.
    const bits = negative
      ? BinaryData.#bitLength(typeof data === 'bigint' ? -data - 1n : -data - 1) + 1
      : Math.max(1, BinaryData.#bitLength(data));
    const precision = ((bits + 3) >> 2) << 2;
    BinaryData.#parsedPrecision = precision;
    BinaryData.#parsedNegative = negative;
    BinaryData.#parsedValue = negative || typeof data === 'bigint' || precision > BinaryData.#numberBits
      ? BinaryData.#truncate(data, precision)
      : data + 0; // + 0 turns -0 into 0
  }

  /**
   * @private
   * @param {string} digits - hex digits without the '0x' prefix
   * @returns {boolean}
   */
  static #parseHex(digits) {
    if (!BinaryData.#hexPattern.test(digits)) { return false; }
    const precision = digits.length * 4;
    BinaryData.#parsedPrecision = precision;
    if (precision === 0) {
      BinaryData.#parsedValue = 0;
    } else if (precision <= BinaryData.#numberBits) {
      BinaryData.#parsedValue = parseInt(digits, 16);
    } else {
      BinaryData.#parsedValue = BigInt('0x' + digits);
    }
    return true;
  }

  /**
   * @private
   * @param {string} digits
   * @returns {boolean}
   */
  static #parseBinaryString(digits) {
    if (!BinaryData.#binaryPattern.test(digits)) { return false; }
    const precision = ((digits.length + 3) >> 2) << 2;
    BinaryData.#parsedPrecision = precision;
    if (precision === 0) {
      BinaryData.#parsedValue = 0;
    } else if (precision <= BinaryData.#numberBits) {
      BinaryData.#parsedValue = parseInt(digits, 2);
    } else {
      BinaryData.#parsedValue = BigInt('0b' + digits);
    }
    return true;
  }

  /**
   * Does not modify the input array.
   * @private
   * @param {binaryArray} data
   * @returns {boolean}
   */
  static #parseBinaryArray(data) {
    const length = data.length;
    const precision = ((length + 3) >> 2) << 2;

    if (precision <= BinaryData.#numberBits) {
      let value = 0;
      for (let i = 0; i < length; i++) {
        const bit = data[i];
        if (bit !== 0 && bit !== 1) { return false; }
        value = value * 2 + bit;
      }
      BinaryData.#parsedValue = value;
    } else {
      let digits = '';
      for (let i = 0; i < length; i++) {
        const bit = data[i];
        if (bit !== 0 && bit !== 1) { return false; }
        digits += bit === 1 ? '1' : '0';
      }
      BinaryData.#parsedValue = BigInt('0b' + digits);
    }
    BinaryData.#parsedPrecision = precision;
    return true;
  }
}


export { BinaryData as default };
