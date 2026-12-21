# BinaryData

A pseudo binary object type class, scripted as an ECMAScript Module, for use within Node based development. 

## Introduction

Internally the **BinaryData** class stores its value as a single unsigned integer plus a precision (bit length), padded out to the nearest multiple of 4 (e.g. 1 word). Values up to 32 bits are held in a plain number; wider values are held in a `BigInt`, so there is no upper limit on the bit length.

When creating a new **BinaryData** instance, a range of different input data types can be used, including:

* **binaryArray**: an array of 1's and 0's (as numbers), e.g. `[ 1, 0, 0, 1, 1, 0, 1 ]`
* **binaryString**: a binary string of 1's and 0's, e.g. `'1001101'`
* **hexString**: a hexadecimal string (containing uppercase A-F characters), prefixed with `'0x'`, e.g. `'0x4D'`, and
* **decimal**: an integer number, e.g. `77`
  * *Any safe integer is accepted (up to ±9,007,199,254,740,991). Negative values are stored in two's complement, e.g. `-1` becomes `'1111'`.*
* **bigint**: a `BigInt` of any size, e.g. `77n`

> **Note:** In the above examples, all types were referencing the same decimal value of 77.

Once you have a new **BinaryData** instance, you are then able to access the base methods to convert the internal binary data into different formats. Or if the binary data requires manipulation, you have access to basic bitwise operations. 

Unlike the default ECMAScript bitwise operators, the **BinaryData** operators will function at the bit depth of the instances value. For example, running the bitwise `not` operation on an initial input **binaryString** value of `'100010'` will return `'11011101'`. This is due to the fact that the initial input was only 6 bits, and therefore padded out nearest word, e.g. 8 bits. The `and`, `or` and `xor` operations keep that bit depth too: their argument is cut down to the instance's bit length, and the result never grows or shrinks.

## Upgrading from v1

Version 2 has these breaking changes:

* **Errors are thrown.** Invalid input throws a `TypeError` (wrong type) or `RangeError` (invalid value) instead of logging with `console.error`. The instance is left unchanged, and `getConversionType()` no longer returns `'error'`.
* **Two's complement.** Negative numbers are stored in two's complement, and `getSignedDecimal()` reads the top bit as a two's complement sign (v1 used a sign bit plus magnitude). `-20862` is now `'1010111010000010'` (v1: `'1101000101111110'`).
* **Bitwise ops keep the bit depth.** `and`, `or` and `xor` no longer change the precision, conversion type or raw value, and they accept hex strings and `BigInt`s.
* **No 32-bit limit.** Decimal input can be any safe integer, `BigInt` input is accepted, the `precision` argument and shift offsets are no longer capped at 32, and `getBigInt()` / `getSignedBigInt()` return exact values.
* **`get()` removed; use `getString()`.** `toString()` is new, so `String(myBinary)` and template strings also give the binary string.
* **Methods that change the value return the instance**, not the binary string, so calls can be chained. This covers `set` (v1 returned `true`/`false`), `and`, `or`, `xor`, `not`, `setBit`, `leftAdd`, `rightAdd`, `leftShift` and `rightShift`. Add `.getString()` where you used the returned string.
* **`getLength()` removed.** It was deprecated in 1.1.0; use `getPrecision()`.
* **Stricter arguments.** `setBit` rejects out-of-range indexes, shift offsets must be non-negative integers, and the `precision` argument must be a non-negative integer.

### Edge cases worth knowing

* **Positive numbers have no sign bit.** `new BinaryData(8)` is `'1000'`, so `getSignedDecimal()` gives `-8`. Pass a precision (e.g. `new BinaryData(8, 8)`) if you need room for a sign.
* **Wider bitwise arguments are cut down.** `new BinaryData('0x0F').or('0xFFF0')` keeps 8 bits and gives `'11111111'`.
* **The `precision` argument never truncates.** `new BinaryData('0xABCD', 8)` stays 16 bits; precisions are rounded up to a multiple of 4.
* **`getDecimal()` rounds above 2^53** (`Number.MAX_SAFE_INTEGER`). Use `getBigInt()` for the exact value.
* **`leftAdd` / `rightAdd` with a negative number add its two's complement bits.** `new BinaryData(1).leftAdd(-1)` gives `'11110001'`.
* **Shifting by the precision or more clears every bit**, e.g. `new BinaryData('0xF').rightShift(100)` gives `'0000'`.

## Prerequisites

* [Node.js](https://nodejs.org/) 22 or later

## Dependencies

### Production

* None!

### Development

* [ESLint](https://www.npmjs.com/package/eslint) 10 (flat config in `eslint.config.js`, run with `npm run lint`)
* [JSDoc](https://www.npmjs.com/package/jsdoc)

## Installation

Nothing complicated here, just a simple npm package, installed with the following command:

```
npm install @tobydeieso/binarydata
```

## Usage

### Importing into your code

ECMAScript Module usage...

```javascript
import BinaryData from '@tobydeieso/binarydata';
```

CommonJS usage (Node.js 22.12 or later, where `require` can load ES modules; the class is the module's `default` export)...

```javascript
const BinaryData = require('@tobydeieso/binarydata').default;
```

### Creating a new BinaryData instance

Using a binary array argument...

```javascript
let myBinary = new BinaryData([1, 0, 1, 1, 1, 0, 1]);
```

Using a binary string argument...

```javascript
let myBinary = new BinaryData('1011101');
```

Using a hexadecimal string argument...

```javascript
let myBinary = new BinaryData('0x5D');
```

Using a decimal number argument...

```javascript
let myBinary = new BinaryData(93);
```

Using a BigInt argument...

```javascript
let myBinary = new BinaryData(93n);
```

Padding to a minimum bit length (negative numbers are sign-extended)...

```javascript
new BinaryData(93, 16).getString();
// '0000000001011101'
new BinaryData(-2, 16).getHex();
// '0xFFFE'
```

### Accessing BinaryData

Just like when creating a new instance using different input formats, it is possible to convert the internal binary array back into the following types:

> **Note:** All operations were run on the initial binary value of `01011101`

**binaryString**

```javascript
myBinary.getString();
// '01011101'
String(myBinary);   // or `${myBinary}`, via toString()
// '01011101'
```

**binaryArray**

```javascript
myBinary.getArray();
// [0, 1, 0, 1, 1, 1, 0, 1]
```

**hexString**

With hex prefix of `0x`...

```javascript
myBinary.getHex();
// '0x5D'
```

Without hex prefix...

```javascript
myBinary.getHex(true);
// '5D'
```

**decimal**

```javascript
myBinary.getDecimal();
// 93
myBinary.getSignedDecimal();
// 93 (the top bit is 0)
```

**bigint** (exact, for values wider than 53 bits)

```javascript
myBinary.getBigInt();
// 93n
myBinary.getSignedBigInt();
// 93n
```

### Bitwise Operations

> **Note:** All operations were run on the initial binary value of `01011101`. They change the instance and return it, so `getString()` (or any other getter) reads the result and calls can be chained.

**and**

```javascript
myBinary.and('10011').getString();
// '00010001'
```

**not**

```javascript
myBinary.not().getString();
// '10100010'
```

**or**

```javascript
myBinary.or('10011').getString();
// '01011111'
```

**xor**

```javascript
myBinary.xor('10011').getString();
// '01001110'
```

### Binary Modifications

> **Note:** All modifications were run on the initial binary value of `0101000101111110`. Like the bitwise operations, they return the instance.

**setBit**

```javascript
myBinary.setBit(7, true).getString();
// '0101000111111110'
```

**leftAdd**

```javascript
myBinary.leftAdd('1011').getString();
// '10110101000101111110'
```

**rightAdd**

```javascript
myBinary.rightAdd('1011').getString();
// '01010001011111101011'
```

**leftShift**

```javascript
myBinary.leftShift(2).getString();
// '0100010111111000'
```

**rightShift**

```javascript
myBinary.rightShift(5).getString();
// '0000001010001011'
```

### Other Methods

**set**

To set a new binary value on the BinaryData instance, just call `set` and pass in any of the types supported by the constructor.

```javascript
myBinary.set('110010111010');
// returns myBinary
```

**Chaining**

Every method that changes the value (`set`, `and`, `or`, `xor`, `not`, `setBit`, `leftAdd`, `rightAdd`, `leftShift`, `rightShift`) returns the instance.

```javascript
new BinaryData(0).set(5).leftShift(2).getHex();
// '0x4'
```

**getPrecision**

To access the bit depth of the BinaryData instance, call `getPrecision`.

```javascript
let myBinary = new BinaryData('1011101');
myBinary.getPrecision();
// 8
```

**getConversionType**

To find out the internal routine used to generate the internal binaryArray data, call `getConversionType`.

```javascript
let myBinary = new BinaryData('1011101');
myBinary.getConversionType();
// 'binaryString'
```

The possible returned values from `getConversionType` are:

* `'binaryArray'`
* `'binaryString'`
* `'hexString'`
* `'decimal'`
* `'bigint'`

### Handling Errors

Invalid input throws. A `TypeError` means the argument has the wrong type; a `RangeError` means it has the right type but an invalid value (e.g. a non-binary character, a fraction or an out-of-range bit index). When a method throws, the instance keeps its previous value.

```javascript
try {
  myBinary.set('13110');
} catch (error) {
  // RangeError: Invalid binary string (input: 13110)
}
```

## Documentation

The detailed JSDoc formatted documentation can be created for this project, by;

1. cloning the repository to your local system `git clone https://github.com/tobydeieso/binarydata.git`, then
2. installing the required packages using `npm install` within the projects folder, and finally
3. running the command `npm run docs`

The documentation will now be accessible from with the `./docs` folder, and all you need to do is open the `index.html` file within your chosen browser.

## Testing and Validation

The tests use Node's built-in test runner (`node:test`), so there is nothing extra to install. Run `npm test` once the repository is on your local system.

A benchmark script is also included: run `node bench/bench.js` (or `node bench/bench.js --json`).

## TODO

* ~~Complete JSDoc code comments.~~
* ~~Convert internal methods to static.~~
* ~~Look for possible optimisations.~~ (v2 integer storage)
* ~~Add extra ignore items for the npm package.~~

## Credits

Developed by Toby De Ieso