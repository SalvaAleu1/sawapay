import "server-only";

const VERSION = 5;
const SIZE = 17 + VERSION * 4;
const DATA_CODEWORDS = 108;
const ECC_CODEWORDS = 26;
const MAX_BYTES = 106;

function gfMul(x: number, y: number) {
  let z = 0;
  for (let i = 0; i < 8; i++) {
    if (y & 1) z ^= x;
    y >>>= 1;
    const carry = x & 0x80;
    x = (x << 1) & 0xff;
    if (carry) x ^= 0x1d;
  }
  return z;
}

function gfPow2(exp: number) {
  let x = 1;
  for (let i = 0; i < exp; i++) x = gfMul(x, 2);
  return x;
}

function polyMultiply(a: number[], b: number[]) {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) out[i + j] = (out[i + j] ?? 0) ^ gfMul(a[i]!, b[j]!);
  }
  return out;
}

function rsGenerator(degree: number) {
  let generator = [1];
  for (let i = 0; i < degree; i++) generator = polyMultiply(generator, [1, gfPow2(i)]);
  return generator;
}

function rsRemainder(data: number[], degree: number) {
  const generator = rsGenerator(degree);
  const result = [...data, ...new Array<number>(degree).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = result[i]!;
    if (!factor) continue;
    for (let j = 0; j < generator.length; j++) {
      result[i + j] = (result[i + j] ?? 0) ^ gfMul(generator[j]!, factor);
    }
  }
  return result.slice(data.length);
}

function appendBits(bits: number[], value: number, length: number) {
  for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
}

function dataCodewords(payload: string) {
  const bytes = [...Buffer.from(payload, "utf8")];
  if (bytes.length > MAX_BYTES) throw new Error("Merchant QR payload is too long.");
  const bits: number[] = [];
  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, 8);
  for (const byte of bytes) appendBits(bits, byte, 8);
  const capacity = DATA_CODEWORDS * 8;
  for (let i = 0; i < Math.min(4, capacity - bits.length); i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const pads = [0xec, 0x11];
  let padIndex = 0;
  while (bits.length < capacity) {
    appendBits(bits, pads[padIndex % 2]!, 8);
    padIndex++;
  }
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let word = 0;
    for (let j = 0; j < 8; j++) word |= bits[i + j]! << (7 - j);
    words.push(word);
  }
  return words;
}

function formatBits(mask: number) {
  const data = (1 << 3) | mask;
  let remainder = data << 10;
  const generator = 0x537;
  const bitLength = (value: number) => value === 0 ? 0 : 32 - Math.clz32(value);
  while (bitLength(remainder) >= bitLength(generator)) {
    remainder ^= generator << (bitLength(remainder) - bitLength(generator));
  }
  return ((data << 10) | remainder) ^ 0x5412;
}

function maskApplies(x: number, y: number) {
  return (x + y) % 2 === 0;
}

export function encodeMerchantQrMatrix(payload: string) {
  const modules = Array.from({ length: SIZE }, () => new Array<boolean>(SIZE).fill(false));
  const functions = Array.from({ length: SIZE }, () => new Array<boolean>(SIZE).fill(false));

  const setFunction = (x: number, y: number, dark: boolean) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    modules[y]![x] = dark;
    functions[y]![x] = true;
  };

  const drawFinder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        setFunction(cx + dx, cy + dy, distance !== 2 && distance !== 4);
      }
    }
  };

  for (let i = 0; i < SIZE; i++) {
    setFunction(6, i, i % 2 === 0);
    setFunction(i, 6, i % 2 === 0);
  }
  drawFinder(3, 3);
  drawFinder(SIZE - 4, 3);
  drawFinder(3, SIZE - 4);

  for (const cy of [6, 30]) {
    for (const cx of [6, 30]) {
      if (functions[cy]![cx]) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          setFunction(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }

  const drawFormat = () => {
    const bits = formatBits(0);
    for (let i = 0; i < 6; i++) setFunction(8, i, Boolean((bits >>> i) & 1));
    setFunction(8, 7, Boolean((bits >>> 6) & 1));
    setFunction(8, 8, Boolean((bits >>> 7) & 1));
    setFunction(7, 8, Boolean((bits >>> 8) & 1));
    for (let i = 9; i < 15; i++) setFunction(14 - i, 8, Boolean((bits >>> i) & 1));
    for (let i = 0; i < 8; i++) setFunction(SIZE - 1 - i, 8, Boolean((bits >>> i) & 1));
    for (let i = 8; i < 15; i++) setFunction(8, SIZE - 15 + i, Boolean((bits >>> i) & 1));
    setFunction(8, SIZE - 8, true);
  };
  drawFormat();

  const data = dataCodewords(payload);
  const codewords = [...data, ...rsRemainder(data, ECC_CODEWORDS)];
  const bits: number[] = [];
  for (const codeword of codewords) appendBits(bits, codeword, 8);

  let bitIndex = 0;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let vertical = 0; vertical < SIZE; vertical++) {
      const upward = ((right + 1) & 2) === 0;
      const y = upward ? SIZE - 1 - vertical : vertical;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        if (functions[y]![x]) continue;
        const bit = bitIndex < bits.length ? bits[bitIndex]! : 0;
        modules[y]![x] = Boolean(bit ^ Number(maskApplies(x, y)));
        bitIndex++;
      }
    }
  }
  drawFormat();
  return modules;
}

export function renderMerchantQrSvg(payload: string) {
  const matrix = encodeMerchantQrMatrix(payload);
  const quiet = 4;
  const viewSize = SIZE + quiet * 2;
  let path = "";
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (matrix[y]![x]) path += "M" + (x + quiet) + " " + (y + quiet) + "h1v1h-1z";
    }
  }
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + viewSize + ' ' + viewSize + '" shape-rendering="crispEdges">' +
    '<rect width="100%" height="100%" fill="white"/><path d="' + path + '" fill="black"/></svg>';
}
