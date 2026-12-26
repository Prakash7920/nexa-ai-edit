import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadingPromise: Promise<FFmpeg> | null = null;

export async function getFFmpeg(
  onStatus?: (msg: string) => void,
): Promise<FFmpeg> {
  if (ffmpegInstance) return ffmpegInstance;
  if (ffmpegLoadingPromise) return ffmpegLoadingPromise;

  ffmpegLoadingPromise = (async () => {
    onStatus?.('Loading FFmpeg WASM engine (first run downloads ~30 MB)...');
    const ffmpeg = new FFmpeg();
    const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
    });
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoadingPromise;
  } catch (err) {
    ffmpegLoadingPromise = null;
    throw err;
  }
}

/**
 * Converts a browser-recorded WebM Blob into a YouTube-ready H.264/AAC MP4 Blob
 * 100% client-side using ffmpeg.wasm (zero server, zero API).
 */
export async function transcodeWebmToMp4(
  webmBlob: Blob,
  onProgress?: (pct: number, msg: string) => void,
): Promise<Blob> {
  const ffmpeg = await getFFmpeg((m) => onProgress?.(5, m));
  const inName = `input-${Date.now()}.webm`;
  const outName = `output-${Date.now()}.mp4`;

  const progressHandler = ({ progress }: { progress: number }) => {
    const pct = Math.max(10, Math.min(99, Math.round(10 + progress * 88)));
    onProgress?.(pct, `Transcoding to MP4 (${pct}%)...`);
  };
  ffmpeg.on('progress', progressHandler);

  try {
    onProgress?.(10, 'Writing video buffer to FFmpeg WASM...');
    const bytes = new Uint8Array(await webmBlob.arrayBuffer());
    await ffmpeg.writeFile(inName, bytes);

    await ffmpeg.exec([
      '-i',
      inName,
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
      outName,
    ]);

    const outData = await ffmpeg.readFile(outName);
    const copy =
      outData instanceof Uint8Array
        ? outData.slice()
        : new TextEncoder().encode(outData);
    onProgress?.(100, 'MP4 ready!');
    return new Blob([copy], { type: 'video/mp4' });
  } finally {
    ffmpeg.off('progress', progressHandler);
    await ffmpeg.deleteFile(inName).catch(() => {});
    await ffmpeg.deleteFile(outName).catch(() => {});
  }
}
