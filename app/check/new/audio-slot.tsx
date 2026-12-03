"use client";
// One audio input: pick a file, or record with the microphone. The microphone only turns on
// when the user presses "Record", and only after they have ticked the consent box.
import { useEffect, useRef, useState } from "react";

interface Props {
  title: string;
  hint: string;
  /** A sentence for the person to read aloud (enrollment only). */
  prompt?: string;
  maxSec: number;
  /** False until the consent box is ticked. */
  canRecord: boolean;
  file: File | null;
  onChange: (file: File | null) => void;
}

const MIME_CHOICES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

export function AudioSlot({ title, hint, prompt, maxSec, canRecord, file, onChange }: Props) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function releaseMic() {
    window.clearInterval(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }
  useEffect(() => releaseMic, []);

  async function startRecording() {
    setMicError(null);
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = mic;
      const mimeType = MIME_CHOICES.find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(mic, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        releaseMic();
        const type = rec.mimeType || "audio/webm";
        onChange(new File(chunks, `recording.${type.includes("mp4") ? "m4a" : "webm"}`, { type }));
      };
      rec.start();
      recorder.current = rec;
      setRecording(true);
      setElapsed(0);
      const startedAt = Date.now();
      timer.current = window.setInterval(() => {
        const sec = (Date.now() - startedAt) / 1000;
        setElapsed(sec);
        if (sec >= maxSec) stopRecording();
      }, 250);
    } catch {
      releaseMic();
      setMicError("Couldn't use the microphone. Allow microphone access in your browser, or upload a file instead.");
    }
  }

  function stopRecording() {
    window.clearInterval(timer.current);
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
    setRecording(false);
  }

  return (
    <section className="card">
      <h2>{title}</h2>
      <p className="hint">{hint}</p>
      {prompt && <p className="prompt">Read aloud: “{prompt}”</p>}

      <div className="row">
        <input
          type="file"
          accept="audio/*,video/mp4,video/webm,.wav,.mp3,.m4a,.webm,.ogg,.flac"
          disabled={recording}
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
        {!recording ? (
          <button type="button" className="btn secondary" disabled={!canRecord} onClick={startRecording}
            title={canRecord ? "" : "Tick the consent box first"}>
            ● Record
          </button>
        ) : (
          <button type="button" className="btn" onClick={stopRecording}>
            <span className="rec-dot" />Stop ({Math.floor(elapsed)}s)
          </button>
        )}
        {file && !recording && (
          <button type="button" className="btn secondary" onClick={() => onChange(null)}>Remove</button>
        )}
      </div>

      {micError && <p className="error">{micError}</p>}
      {file && !recording && (
        <>
          <p className="hint">{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</p>
          {previewUrl && <audio controls src={previewUrl} />}
        </>
      )}
    </section>
  );
}
