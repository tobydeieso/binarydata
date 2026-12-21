/*!
 * @tobydeieso/BinaryData - Benchmark Script
 * Run with: node bench/bench.js [--json] [--time=ms]
 * Zero dependencies (node:perf_hooks). Each case runs a warm-up, then several timed
 * samples; the median ops/sec and the spread across samples are reported.
 */

import { performance } from 'node:perf_hooks';
import BinaryData from '../index.js';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const timeArg = args.find(a => a.startsWith('--time='));
const SAMPLE_MS = timeArg ? Number(timeArg.split('=')[1]) : 200;
const SAMPLES = 9;
const WARMUP_MS = 200;

// Inputs: everything valid, so console.error never fires inside a timed loop.
const DEC8 = 0xA5, DEC16 = 0xBEEF, DEC32 = 0xDEADBEEF;
const HEX8 = '0xA5', HEX32 = '0xDEADBEEF';
const STR8 = '10100101', STR32 = DEC32.toString(2);
const ARR8 = [...STR8].map(Number), ARR32 = [...STR32].map(Number);

const b8 = new BinaryData(DEC8), b16 = new BinaryData(DEC16), b32 = new BinaryData(DEC32);

let sink; // keeps results alive so the optimiser can't drop the work

const cases = [
  // Construction / set() from each input type and width
  ['set decimal 8-bit', () => { sink = new BinaryData(DEC8); }],
  ['set decimal 16-bit', () => { sink = new BinaryData(DEC16); }],
  ['set decimal 32-bit', () => { sink = new BinaryData(DEC32); }],
  ['set hexString 8-bit', () => { sink = new BinaryData(HEX8); }],
  ['set hexString 32-bit', () => { sink = new BinaryData(HEX32); }],
  ['set binaryString 8-bit', () => { sink = new BinaryData(STR8); }],
  ['set binaryString 32-bit', () => { sink = new BinaryData(STR32); }],
  // the array is copied per call because v1 pads the caller's array in place
  ['set binaryArray 8-bit', () => { sink = new BinaryData(ARR8.slice()); }],
  ['set binaryArray 32-bit', () => { sink = new BinaryData(ARR32.slice()); }],
  ['set() reuse instance, decimal 16-bit', () => { b16.set(DEC16); }],

  // Padding (precision argument)
  ['set decimal 8-bit, precision 16', () => { sink = new BinaryData(DEC8, 16); }],
  ['set decimal 8-bit, precision 32', () => { sink = new BinaryData(DEC8, 32); }],
  ['set hexString 8-bit, precision 32', () => { sink = new BinaryData(HEX8, 32); }],

  // Read-outs
  ['getString() 32-bit', () => { sink = b32.getString(); }],
  ['getArray() 32-bit', () => { sink = b32.getArray(); }],
  ['getHex() 8-bit', () => { sink = b8.getHex(); }],
  ['getHex() 16-bit', () => { sink = b16.getHex(); }],
  ['getHex() 32-bit', () => { sink = b32.getHex(); }],
  ['getDecimal() 8-bit', () => { sink = b8.getDecimal(); }],
  ['getDecimal() 16-bit', () => { sink = b16.getDecimal(); }],
  ['getDecimal() 32-bit', () => { sink = b32.getDecimal(); }],

  // Bitwise ops (16-bit, so results stay positive in v1; each op re-seeds first).
  // String(...) reads the result as a binary string in both versions: v1 returns a string, v2 the instance.
  ...(() => {
    const t = new BinaryData(DEC16);
    return [
      ['and decimal 16-bit', () => { t.set(DEC16); sink = String(t.and(0x0FF0)); }],
      ['or decimal 16-bit', () => { t.set(DEC16); sink = String(t.or(0x0FF0)); }],
      ['xor decimal 16-bit', () => { t.set(DEC16); sink = String(t.xor(0x0FF0)); }],
      ['and binaryString 16-bit', () => { t.set(DEC16); sink = String(t.and('0000111111110000')); }],
      ['xor binaryArray 16-bit', () => { t.set(DEC16); sink = String(t.xor([0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,0])); }],
      ['not 16-bit', () => { t.set(DEC16); sink = String(t.not()); }],
      ['(baseline) set decimal 16-bit only', () => { t.set(DEC16); }],
    ];
  })(),

  // Shifts (left then right on the same instance keeps width constant)
  ...(() => {
    const s16 = new BinaryData(DEC16), s32 = new BinaryData(DEC32);
    return [
      ['leftShift(4)+rightShift(4) 16-bit', () => { s16.leftShift(4); sink = String(s16.rightShift(4)); }],
      ['leftShift(1)+rightShift(1) 32-bit', () => { s32.leftShift(1); sink = String(s32.rightShift(1)); }],
      ['leftShift(16)+rightShift(16) 32-bit', () => { s32.leftShift(16); sink = String(s32.rightShift(16)); }],
    ];
  })(),
];

function runFor(fn, ms) {
  // Calibrate a batch size so timer overhead is negligible
  let batch = 1;
  for (;;) {
    const t0 = performance.now();
    for (let i = 0; i < batch; i++) fn();
    const dt = performance.now() - t0;
    if (dt > 5) break;
    batch *= 2;
  }
  let ops = 0;
  const t0 = performance.now();
  let t;
  do {
    for (let i = 0; i < batch; i++) fn();
    ops += batch;
    t = performance.now() - t0;
  } while (t < ms);
  return ops / (t / 1000);
}

const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : n.toFixed(0);

const results = [];
for (const [name, fn] of cases) {
  runFor(fn, WARMUP_MS);
  const samples = [];
  for (let i = 0; i < SAMPLES; i++) samples.push(runFor(fn, SAMPLE_MS));
  const med = median(samples);
  const spread = (Math.max(...samples) - Math.min(...samples)) / med * 100;
  results.push({ name, opsPerSec: Math.round(med), nsPerOp: +(1e9 / med).toFixed(1), spreadPct: +spread.toFixed(1) });
  if (!asJson) {
    console.log(`${name.padEnd(40)} ${fmt(med).padStart(8)} ops/s  ${(1e9 / med).toFixed(0).padStart(7)} ns/op  ±${spread.toFixed(1)}%`);
  }
}

if (asJson) {
  console.log(JSON.stringify({ node: process.version, platform: `${process.platform}-${process.arch}`, sampleMs: SAMPLE_MS, samples: SAMPLES, results }, null, 2));
} else {
  console.log(`\nNode ${process.version}, ${process.platform}-${process.arch}, ${SAMPLES} samples x ${SAMPLE_MS} ms, median shown`);
}
void sink;
