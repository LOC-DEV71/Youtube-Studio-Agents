/** A plain, uncompressed zip that any computer opens. Pictures and clips do not get smaller anyway. */
import { createReadStream } from "node:fs";
import { mkdir, open, stat, utimes } from "node:fs/promises";
import { dirname, join } from "node:path";
import { crc32 } from "node:zlib";

const MOST = 0xffffffff;
const UTF8 = 0x0800;

function header(signature, name, { size, crc, at }) {
  const central = signature === 0x02014b50;
  const big = size >= MOST || (central && at >= MOST);
  const extra = Buffer.alloc(big ? (central ? 28 : 20) : 0);
  if (big) {
    extra.writeUInt16LE(1, 0);
    extra.writeUInt16LE(extra.length - 4, 2);
    extra.writeBigUInt64LE(BigInt(size), 4);
    extra.writeBigUInt64LE(BigInt(size), 12);
    if (central) extra.writeBigUInt64LE(BigInt(at), 20);
  }
  const head = Buffer.alloc(central ? 46 : 30);
  head.writeUInt32LE(signature, 0);
  const from = central ? 6 : 4;
  if (central) head.writeUInt16LE(45, 4);
  head.writeUInt16LE(45, from);
  head.writeUInt16LE(UTF8, from + 2);
  head.writeUInt16LE(0x21, from + 8); // 1 January 1980: the real times are kept elsewhere.
  head.writeUInt32LE(crc, from + 10);
  head.writeUInt32LE(big ? MOST : size, from + 14);
  head.writeUInt32LE(big ? MOST : size, from + 18);
  head.writeUInt16LE(name.length, from + 22);
  head.writeUInt16LE(extra.length, from + 24);
  if (central) head.writeUInt32LE(big ? MOST : at, 42);
  return Buffer.concat([head, name, extra]);
}

/** Packs these paths of the folder and tells, for each, where it lies in the zip and its checksum. */
export async function writeZip(folder, paths, zip) {
  const out = await open(zip, "w");
  const entries = {};
  try {
    let end = 0;
    const add = async (bytes) => {
      await out.write(bytes, 0, bytes.length, end);
      end += bytes.length;
    };
    for (const path of paths) {
      const name = Buffer.from(path, "utf8");
      const { size } = await stat(join(folder, path));
      const at = end;
      await add(header(0x04034b50, name, { size, crc: 0 }));
      const start = end;
      let crc = 0;
      for await (const chunk of createReadStream(join(folder, path))) {
        crc = crc32(chunk, crc);
        await add(chunk);
      }
      if (end - start !== size)
        throw new Error(`"${path}" changed while it was packed. Try again.`);
      // The checksum is known only now.
      const head = header(0x04034b50, name, { size, crc });
      await out.write(head, 0, head.length, at);
      entries[path] = { size, crc, at, start };
    }
    const from = end;
    for (const path of paths)
      await add(header(0x02014b50, Buffer.from(path, "utf8"), entries[path]));
    const length = end - from;
    const big = Buffer.alloc(76);
    big.writeUInt32LE(0x06064b50, 0);
    big.writeBigUInt64LE(44n, 4);
    big.writeUInt16LE(45, 12);
    big.writeUInt16LE(45, 14);
    big.writeBigUInt64LE(BigInt(paths.length), 24);
    big.writeBigUInt64LE(BigInt(paths.length), 32);
    big.writeBigUInt64LE(BigInt(length), 40);
    big.writeBigUInt64LE(BigInt(from), 48);
    big.writeUInt32LE(0x07064b50, 56);
    big.writeBigUInt64LE(BigInt(end), 64);
    big.writeUInt32LE(1, 72);
    const last = Buffer.alloc(22);
    last.writeUInt32LE(0x06054b50, 0);
    last.writeUInt16LE(Math.min(paths.length, 0xffff), 8);
    last.writeUInt16LE(Math.min(paths.length, 0xffff), 10);
    last.writeUInt32LE(Math.min(length, MOST), 12);
    last.writeUInt32LE(Math.min(from, MOST), 16);
    await add(Buffer.concat([big, last]));
  } finally {
    await out.close();
  }
  return entries;
}

const reading = (zip, { size, start }) =>
  size ? createReadStream(zip, { start, end: start + size - 1 }) : [];

/** Reads every file inside once more, as written on the disk. */
export async function checkZip(zip, entries) {
  for (const [path, entry] of Object.entries(entries)) {
    let crc = 0;
    for await (const chunk of reading(zip, entry)) crc = crc32(chunk, crc);
    if (crc !== entry.crc) throw new Error(`"${path}" was not packed well.`);
  }
}

/** Puts one file back, unless there is one already. */
export async function unpack(zip, entry, to, time) {
  await mkdir(dirname(to), { recursive: true });
  const file = await open(to, "wx").catch((error) => {
    if (error.code === "EEXIST") return null;
    throw error;
  });
  if (!file) return;
  try {
    for await (const chunk of reading(zip, entry)) await file.writeFile(chunk);
  } finally {
    await file.close();
  }
  await utimes(to, time / 1000, time / 1000);
}
