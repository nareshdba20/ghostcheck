// A small WAV reader: 16-bit PCM or 32-bit float, any number of channels (mixed down to mono).
// Other formats (webm, mp3, m4a) get converted to WAV before they reach this point.
import { closeSync, openSync, readFileSync, readSync, statSync } from "node:fs";

export interface Audio {
  samples: Float32Array; // mono, -1..1
  sampleRate: number;
}

export function parseWav(buf: Buffer): Audio {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("not a WAV file");
  }
  let format = 0;
  let channels = 0;
  let sampleRate = 0;
  let bits = 0;
  let dataStart = -1;
  let dataLen = 0;

  for (let pos = 12; pos + 8 <= buf.length; ) {
    const id = buf.toString("ascii", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === "fmt ") {
      format = buf.readUInt16LE(body);
      channels = buf.readUInt16LE(body + 2);
      sampleRate = buf.readUInt32LE(body + 4);
      bits = buf.readUInt16LE(body + 14);
      if (format === 0xfffe && size >= 26) format = buf.readUInt16LE(body + 24); // WAVE_FORMAT_EXTENSIBLE
    } else if (id === "data") {
      dataStart = body;
      dataLen = Math.min(size, buf.length - body); // streamed files can have a wrong size
      break;
    }
    pos = body + size + (size % 2);
  }
  if (dataStart < 0 || !channels) throw new Error("WAV file has no audio data");

  const isPcm16 = format === 1 && bits === 16;
  const isFloat32 = format === 3 && bits === 32;
  if (!isPcm16 && !isFloat32) throw new Error(`unsupported WAV format (format ${format}, ${bits} bits); use 16-bit PCM`);

  const bytes = bits / 8;
  const n = Math.floor(dataLen / (bytes * channels));
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const off = dataStart + (i * channels + c) * bytes;
      sum += isPcm16 ? buf.readInt16LE(off) / 32768 : buf.readFloatLE(off);
    }
    samples[i] = sum / channels;
  }
  return { samples, sampleRate };
}

/** Length of a WAV file in seconds, reading only its header (so long files stay cheap). */
export function wavDurationSec(path: string): number {
  const size = statSync(path).size;
  const fd = openSync(path, "r");
  try {
    const head = Buffer.alloc(Math.min(size, 4096));
    readSync(fd, head, 0, head.length, 0);
    if (head.toString("ascii", 0, 4) !== "RIFF") throw new Error("not a WAV file");
    let bytesPerSecond = 0;
    for (let pos = 12; pos + 8 <= head.length; ) {
      const id = head.toString("ascii", pos, pos + 4);
      const chunk = head.readUInt32LE(pos + 4);
      const body = pos + 8;
      if (id === "fmt ") {
        const channels = head.readUInt16LE(body + 2);
        const rate = head.readUInt32LE(body + 4);
        const bits = head.readUInt16LE(body + 14);
        bytesPerSecond = rate * channels * (bits / 8);
      } else if (id === "data") {
        if (!bytesPerSecond) throw new Error("WAV header is incomplete");
        return Math.min(chunk, size - body) / bytesPerSecond; // the stored size can be wrong in streamed files
      }
      pos = body + chunk + (chunk % 2);
    }
    throw new Error("WAV file has no audio data");
  } finally {
    closeSync(fd);
  }
}

export function readWav(path: string): Audio {
  return parseWav(readFileSync(path));
}
