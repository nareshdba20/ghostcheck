// Converts any uploaded audio (wav, mp3, m4a, webm/opus from a browser recorder, even a video file)
// into the 16 kHz mono 16-bit WAV the models need. Uses the ffmpeg binary from the ffmpeg-static package.
import { execFile } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import ffmpegPath from "ffmpeg-static";
import { wavDurationSec } from "../worker/wav";

/** A problem with the uploaded file itself, safe to show to the user. */
export class AudioError extends Error {}

export interface ConvertedAudio {
  durationSec: number;
}

/**
 * @param input    the uploaded bytes
 * @param outPath  where to write the WAV
 * @param maxSec   audio beyond this is cut off while converting; the caller checks the length afterwards
 */
export async function convertToWav(input: Buffer, outPath: string, maxSec: number): Promise<ConvertedAudio> {
  if (!ffmpegPath) throw new Error("ffmpeg is not available on this platform");
  // The upload's own file name is never used, only a fixed temporary name next to the output.
  const tempIn = `${outPath}.upload`;
  writeFileSync(tempIn, input);
  try {
    await new Promise<void>((resolve, reject) => {
      execFile(
        ffmpegPath as string,
        [
          "-hide_banner", "-nostdin", "-y",
          "-i", tempIn,
          "-vn", "-map", "0:a:0",
          "-ac", "1", "-ar", "16000", "-sample_fmt", "s16",
          "-t", String(maxSec + 1),
          outPath,
        ],
        { timeout: 120_000, maxBuffer: 1024 * 1024, windowsHide: true },
        (err) => (err ? reject(new AudioError("This file could not be read as audio. Try a WAV, MP3, M4A or WebM recording.")) : resolve()),
      );
    });
    return { durationSec: wavDurationSec(outPath) };
  } catch (err) {
    rmSync(outPath, { force: true });
    if (err instanceof AudioError) throw err;
    throw new AudioError("This file could not be read as audio. Try a WAV, MP3, M4A or WebM recording.");
  } finally {
    rmSync(tempIn, { force: true });
  }
}
