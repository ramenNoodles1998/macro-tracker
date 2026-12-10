/**
 * Turns a photo of a nutrition label into text, entirely on the phone.
 *
 * Every piece of the reader is served from this app's own origin, never a CDN, so the
 * service worker precaches it and scanning works offline:
 * - the Tesseract.js library, as a lazy chunk (imported below on first use, so opening
 *   the app costs nothing extra);
 * - its Web Worker script and the WASM core, as hashed assets via `?url`;
 * - `public/eng.traineddata.gz`, the English model, at the base path. Tesseract builds
 *   that URL as `${langPath}/eng.traineddata.gz`, so the file name cannot be hashed.
 *
 * Only the SIMD + LSTM core is shipped (one 3.8 MB file instead of six). Every browser
 * the app targets has WASM SIMD, including iOS Safari since 16.4.
 */
import workerUrl from "tesseract.js/dist/worker.min.js?url";
import coreUrl from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";

/** Longest side, in pixels, of the image handed to OCR. A 12 MP photo is ~4000 px. */
const MAX_SIDE = 2000;

/*
 * Turns tried in order, in degrees. Tesseract copes with about 6 degrees of tilt on its
 * own and loses lines from about 10 (measured on the FDA sample label photographed at
 * 3, 6, 10 and 15 degrees), so a hand-held photo that comes back short is read again
 * turned each way. The caller stops early once it has what it needs.
 */
const ANGLES = [0, 8, -8, 15, -15];

function absolute(url: string): string {
  return new URL(url, location.href).href;
}

/** Decodes the photo (honouring its EXIF rotation) and scales it down to MAX_SIDE. */
async function toCanvas(photo: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(photo);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    return draw(bitmap, Math.round(bitmap.width * scale), Math.round(bitmap.height * scale), 0);
  } finally {
    bitmap.close();
  }
}

/**
 * Draws `image` at `w` x `h`, turned by `degrees` about its centre, on a white canvas
 * grown to the turned bounding box so no corner of the label is cut off.
 */
function draw(image: CanvasImageSource, w: number, h: number, degrees: number): HTMLCanvasElement {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * cos + h * sin));
  canvas.height = Math.max(1, Math.round(w * sin + h * cos));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);
  ctx.drawImage(image, -w / 2, -h / 2, w, h);
  return canvas;
}

/**
 * Reads all the text in `photo`, once per angle in ANGLES, yielding each result. Stop
 * consuming (`break` out of the `for await`) as soon as a reading is good enough; that
 * runs the `finally` below and terminates the worker, which would otherwise hold tens
 * of MB of WASM memory on the phone.
 */
export async function* photoTexts(photo: Blob): AsyncGenerator<string, void, undefined> {
  const [{ createWorker, OEM }, upright] = await Promise.all([import("tesseract.js"), toCanvas(photo)]);
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: absolute(workerUrl),
    corePath: absolute(coreUrl),
    langPath: absolute(import.meta.env.BASE_URL).replace(/\/$/, ""),
    // The service worker already caches the model; Tesseract's own IndexedDB copy
    // would store the same 11 MB again, unzipped.
    cacheMethod: "none",
    // A blob: worker is not reliably controlled by the service worker, which would
    // break offline loading of the core and the model.
    workerBlobURL: false,
  });
  try {
    for (const angle of ANGLES) {
      const canvas = angle === 0 ? upright : draw(upright, upright.width, upright.height, angle);
      const { data } = await worker.recognize(canvas);
      yield data.text;
    }
  } finally {
    await worker.terminate();
  }
}
