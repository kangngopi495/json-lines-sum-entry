import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

// JSON Lines Sum Sprint: read the single case file from /input, write
// "<sum> <count>" to /output. Only lines whose amount is an integer count.
// Sums can pass 2^53, so the accumulator is a BigInt.

// Input/output locations: the sandbox mounts them at /input and /output,
// and every driver also names them in the environment (the process
// driver points them at host directories instead). Read the variables
// first so the program works under both.
const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Find the one input file.
const names = readdirSync(inputDir);
let inName = "";
for (const n of names) {
  if (n.endsWith(".in")) {
    inName = n;
    break;
  }
}
const id = inName.slice(0, -3);
const buf = readFileSync(inputDir + "/" + inName);
const len = buf.length;

let sum = 0n;
let count = 0;

// Skip a JSON string starting at i (buf[i] === '"'). Returns the index
// just past the closing quote. Backslash escapes consume the next byte,
// so an escaped quote never ends the string and a doubled backslash
// never escapes the quote after it.
function skipString(i: number, end: number): number {
  i++;
  while (i < end) {
    const b = buf[i];
    if (b === 92) {
      i += 2;
      continue;
    }
    if (b === 34) return i + 1;
    i++;
  }
  return i;
}

// Value of one hex digit byte.
function hexVal(b: number): number {
  if (b >= 48 && b <= 57) return b - 48;
  if (b >= 97 && b <= 102) return b - 87;
  return b - 55; // 'A'..'F'
}

// Decode a short key string starting at i (buf[i] === '"') into a JS
// string, handling JSON escapes, and return [decoded, index past quote].
function decodeKey(i: number, end: number): [string, number] {
  let out = "";
  i++;
  while (i < end) {
    const b = buf[i];
    if (b === 34) return [out, i + 1];
    if (b === 92) {
      const e = buf[i + 1];
      if (e === 117) {
        // \uXXXX, with surrogate-pair support.
        let cp =
          (hexVal(buf[i + 2]) << 12) |
          (hexVal(buf[i + 3]) << 8) |
          (hexVal(buf[i + 4]) << 4) |
          hexVal(buf[i + 5]);
        i += 6;
        if (cp >= 0xd800 && cp <= 0xdbff && buf[i] === 92 && buf[i + 1] === 117) {
          const lo =
            (hexVal(buf[i + 2]) << 12) |
            (hexVal(buf[i + 3]) << 8) |
            (hexVal(buf[i + 4]) << 4) |
            hexVal(buf[i + 5]);
          if (lo >= 0xdc00 && lo <= 0xdfff) {
            cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00);
            i += 6;
          }
        }
        out += String.fromCodePoint(cp);
        continue;
      }
      if (e === 110) out += "\n";
      else if (e === 116) out += "\t";
      else if (e === 114) out += "\r";
      else if (e === 98) out += "\b";
      else if (e === 102) out += "\f";
      else out += String.fromCharCode(e);
      i += 2;
      continue;
    }
    // Raw byte (ASCII or one byte of a UTF-8 sequence); keys that matter
    // here are ASCII, and multi-byte sequences never contain a byte
    // equal to '"' or '\\', so a byte-wise walk stays aligned.
    out += String.fromCharCode(b);
    i++;
  }
  return [out, i];
}

// Parse one line [start, end). Adds to sum/count when the line carries
// an integer amount.
function scanLine(start: number, end: number): void {
  let i = start;
  while (i < end && buf[i] === 32) i++;
  if (i >= end || buf[i] !== 123) return; // empty line or not an object
  i++;
  for (;;) {
    while (i < end && buf[i] === 32) i++;
    if (i >= end) return;
    if (buf[i] === 125) return; // '}'
    if (buf[i] !== 34) return;
    // Key: fast path for the plain bytes "amount".
    let isAmount = false;
    if (
      i + 8 < end &&
      buf[i + 1] === 97 &&
      buf[i + 2] === 109 &&
      buf[i + 3] === 111 &&
      buf[i + 4] === 117 &&
      buf[i + 5] === 110 &&
      buf[i + 6] === 116 &&
      buf[i + 7] === 34
    ) {
      isAmount = true;
      i += 8;
    } else {
      const [key, next] = decodeKey(i, end);
      isAmount = key === "amount";
      i = next;
    }
    while (i < end && buf[i] === 32) i++;
    if (i >= end || buf[i] !== 58) return; // ':'
    i++;
    while (i < end && buf[i] === 32) i++;
    if (i >= end) return;
    // Value.
    const c = buf[i];
    if (c === 34) {
      i = skipString(i, end);
    } else if (c === 116) {
      i += 4; // true
    } else if (c === 102) {
      i += 5; // false
    } else if (c === 110) {
      i += 4; // null
    } else if (c === 45 || (c >= 48 && c <= 57)) {
      // Number: digits only (after an optional minus) counts. Amounts are
      // bounded by 2^53 - 1, so they fit exactly in a JS number; convert
      // to BigInt once per counted line instead of once per digit.
      const numStart = i;
      let neg = false;
      if (buf[i] === 45) {
        neg = true;
        i++;
      }
      let v = 0;
      let digits = 0;
      while (i < end && buf[i] >= 48 && buf[i] <= 57) {
        v = v * 10 + (buf[i] - 48);
        i++;
        digits++;
      }
      let isInt = digits > 0;
      // A fraction or exponent disqualifies the value; consume the rest
      // of the token so scanning stays aligned.
      while (
        i < end &&
        ((buf[i] >= 48 && buf[i] <= 57) ||
          buf[i] === 46 ||
          buf[i] === 101 ||
          buf[i] === 69 ||
          buf[i] === 43 ||
          buf[i] === 45)
      ) {
        if (buf[i] === 46 || buf[i] === 101 || buf[i] === 69) isInt = false;
        i++;
      }
      if (isAmount && isInt) {
        sum += BigInt(neg ? -v : v);
        count++;
      }
    } else {
      return;
    }
    while (i < end && buf[i] === 32) i++;
    if (i < end && buf[i] === 44) {
      i++;
      continue;
    }
    return;
  }
}

let pos = 0;
while (pos < len) {
  let nl = buf.indexOf(10, pos);
  if (nl === -1) nl = len;
  if (nl > pos) scanLine(pos, nl);
  pos = nl + 1;
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(outputDir + "/" + id + ".out", sum.toString() + " " + count + "\n");
