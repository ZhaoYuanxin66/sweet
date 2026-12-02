import heic2any from 'heic2any';

export interface ProcessedImage {
  fullBlob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  filename: string;
}

async function decodeImageSource(file: File): Promise<ImageBitmap | HTMLImageElement> {
  let targetBlob: Blob = file;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.heic') || lower.endsWith('.heif') || file.type === 'image/heic' || file.type === 'image/heif') {
    try {
      if (typeof createImageBitmap === 'function') {
        return await createImageBitmap(file, { imageOrientation: 'from-image' });
      }
    } catch {
      const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
      targetBlob = Array.isArray(converted) ? converted[0] : converted;
    }
  }

  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(targetBlob, { imageOrientation: 'from-image' });
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return await new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(targetBlob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function resizeToJpeg(
  source: ImageBitmap | HTMLImageElement,
  maxSide: number,
  quality: number
): Promise<{ blob: Blob; width: number; height: number }> {
  const srcW = source instanceof ImageBitmap ? source.width : source.naturalWidth;
  const srcH = source instanceof ImageBitmap ? source.height : source.naturalHeight;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('图片压缩失败'));
        else resolve({ blob, width, height });
      },
      'image/jpeg',
      quality
    );
  });
}

export async function processImageFile(file: File): Promise<ProcessedImage> {
  const source = await decodeImageSource(file);
  const full = await resizeToJpeg(source, 2048, 0.88);
  const thumb = await resizeToJpeg(source, 720, 0.8);
  if (source instanceof ImageBitmap) source.close();
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
  return {
    fullBlob: full.blob,
    thumbBlob: thumb.blob,
    width: full.width,
    height: full.height,
    filename: `${baseName}.jpg`
  };
}

// ============================================================
// Cross-platform Audio Recorder (iOS audio/mp4 or universal WAV)
// ============================================================

export interface AudioRecordingResult {
  blob: Blob;
  mimeType: string;
  filename: string;
  durationSec: number;
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  // Downsample to 16kHz for compact size (~32KB/sec) & 100% iOS/Android compatibility
  const targetRate = Math.min(16000, sampleRate);
  const ratio = sampleRate / targetRate;
  const newLength = Math.floor(samples.length / ratio);
  const buffer = new ArrayBuffer(44 + newLength * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + newLength * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, newLength * 2, true);

  let offset = 44;
  for (let i = 0; i < newLength; i++) {
    const idx = Math.min(samples.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, samples[idx]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export class CrossPlatformRecorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private audioCtx: AudioContext | null = null;
  private pcmChunks: Float32Array[] = [];
  private processor: ScriptProcessorNode | null = null;
  private startedAt = 0;
  private useNativeMp4 = false;

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.startedAt = Date.now();

    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/mp4')) {
      this.useNativeMp4 = true;
      this.chunks = [];
      this.recorder = new MediaRecorder(this.stream, { mimeType: 'audio/mp4' });
      this.recorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.chunks.push(e.data);
      };
      this.recorder.start();
      return;
    }

    // Universal fallback: WebAudio -> 16kHz mono WAV (playable on both iOS and Android)
    this.useNativeMp4 = false;
    this.pcmChunks = [];
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new Ctx();
    const source = this.audioCtx.createMediaStreamSource(this.stream);
    this.processor = this.audioCtx.createScriptProcessor(4096, 1, 1);
    this.processor.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      this.pcmChunks.push(new Float32Array(input));
    };
    source.connect(this.processor);
    this.processor.connect(this.audioCtx.destination);
  }

  async stop(): Promise<AudioRecordingResult> {
    const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 100) / 10);

    if (this.useNativeMp4 && this.recorder) {
      const blob = await new Promise<Blob>((resolve) => {
        this.recorder!.onstop = () => resolve(new Blob(this.chunks, { type: 'audio/mp4' }));
        this.recorder!.stop();
      });
      this.cleanup();
      return { blob, mimeType: 'audio/mp4', filename: 'voice.m4a', durationSec };
    }

    const sampleRate = this.audioCtx?.sampleRate || 44100;
    const totalLen = this.pcmChunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const c of this.pcmChunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    this.cleanup();
    const wavBlob = encodeMonoWav(merged, sampleRate);
    return { blob: wavBlob, mimeType: 'audio/wav', filename: 'voice.wav', durationSec };
  }

  cleanup(): void {
    try {
      this.processor?.disconnect();
      this.audioCtx?.close();
    } catch {
      // ignore
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.recorder = null;
    this.processor = null;
    this.audioCtx = null;
  }
}
