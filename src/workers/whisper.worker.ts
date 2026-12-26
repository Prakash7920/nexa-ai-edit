/// <reference lib="webworker" />
import { pipeline, env } from '@huggingface/transformers';

// Run 100% locally in browser cache — no API keys or private servers.
env.allowLocalModels = false;
env.useBrowserCache = true;

export type WhisperWorkerRequest = {
  type: 'transcribe';
  audio: Float32Array;
  model: string;
  language: string;
};

export type WhisperWorkerResponse =
  | { type: 'status'; message: string; progress?: number }
  | { type: 'result'; chunks: Array<{ timestamp: [number, number | null]; text: string }> }
  | { type: 'error'; error: string };

let cachedPipeline: unknown = null;
let cachedModel = '';

self.onmessage = async (event: MessageEvent<WhisperWorkerRequest>) => {
  const data = event.data;
  if (data.type !== 'transcribe') return;

  try {
    if (!cachedPipeline || cachedModel !== data.model) {
      self.postMessage({
        type: 'status',
        message: `Loading ${data.model} in browser cache (one-time download)...`,
        progress: 8,
      } satisfies WhisperWorkerResponse);

      cachedPipeline = await pipeline('automatic-speech-recognition', data.model, {
        progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
          if (info.status === 'progress' && typeof info.progress === 'number') {
            self.postMessage({
              type: 'status',
              message: `Downloading ${info.file ?? 'model'} (${Math.round(info.progress)}%)`,
              progress: Math.round(info.progress),
            } satisfies WhisperWorkerResponse);
          }
        },
      });
      cachedModel = data.model;
    }

    self.postMessage({
      type: 'status',
      message: 'Transcribing audio offline with Whisper WASM...',
      progress: 50,
    } satisfies WhisperWorkerResponse);

    const asr = cachedPipeline as (
      audio: Float32Array,
      opts: Record<string, unknown>,
    ) => Promise<{
      text: string;
      chunks?: Array<{ timestamp: [number, number | null]; text: string }>;
    }>;

    const opts: Record<string, unknown> = {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
    };
    if (data.language && data.language !== 'auto') {
      opts.language = data.language;
      opts.task = 'transcribe';
    }

    const output = await asr(data.audio, opts);
    const chunks =
      output.chunks && output.chunks.length > 0
        ? output.chunks
        : [{ timestamp: [0, null] as [number, number | null], text: output.text }];

    self.postMessage({ type: 'result', chunks } satisfies WhisperWorkerResponse);
  } catch (err) {
    self.postMessage({
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    } satisfies WhisperWorkerResponse);
  }
};
