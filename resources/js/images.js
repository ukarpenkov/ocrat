import { fail } from "./errors.js";

export const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "tif", "tiff", "heic", "heif"];

function component(pixel, mask, shift) {
  if (!mask) return 255;
  let value = (pixel & mask) >>> shift;
  let bits = 0;
  let probe = mask >>> shift;
  while (probe) {
    bits += 1;
    probe >>>= 1;
  }
  if (bits > 8) value >>>= bits - 8;
  return value & 255;
}

function clipboardToRgba(image) {
  const width = image.width | 0;
  const height = image.height | 0;
  const channels = Math.floor((image.bpp || 32) / 8);
  const stride = image.bpr | 0;
  if (width < 1 || height < 1 || channels < 3 || stride < width * channels) {
    throw fail("corrupt");
  }
  const source = image.data;
  if (source.length < stride * height) throw fail("corrupt");
  const out = new Uint8ClampedArray(width * height * 4);
  const redShift = image.redShift | 0;
  const greenShift = image.greenShift | 0;
  const blueShift = image.blueShift | 0;
  const alphaShift = image.alphaShift | 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = y * stride + x * channels;
      let pixel = 0;
      for (let i = 0; i < channels && i < 4; i += 1) {
        pixel |= source[offset + i] << (8 * i);
      }
      pixel >>>= 0;
      const target = (y * width + x) * 4;
      out[target] = component(pixel, image.redMask >>> 0, redShift);
      out[target + 1] = component(pixel, image.greenMask >>> 0, greenShift);
      out[target + 2] = component(pixel, image.blueMask >>> 0, blueShift);
      out[target + 3] = image.alphaMask
        ? component(pixel, image.alphaMask >>> 0, alphaShift)
        : 255;
    }
  }
  return out;
}

function rgbaToPngBlob(rgba, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw fail("corrupt");
  const pixels = context.createImageData(width, height);
  pixels.data.set(rgba);
  context.putImageData(pixels, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      canvas.width = 0;
      canvas.height = 0;
      if (!blob) reject(fail("corrupt"));
      else resolve(blob);
    }, "image/png");
  });
}

export async function assertDecodable(blob) {
  if (!blob || blob.size === 0) throw fail("corrupt");
  try {
    const bitmap = await createImageBitmap(blob);
    bitmap.close();
  } catch {
    throw fail("corrupt");
  }
}

export function isImageFile(file) {
  const dot = file.name.lastIndexOf(".");
  return file.type.startsWith("image/")
    || (dot >= 0 && IMAGE_EXTENSIONS.includes(file.name.slice(dot + 1).toLowerCase()));
}

export async function readImageFile(filePath) {
  let data;
  try {
    data = await Neutralino.filesystem.readBinaryFile(filePath);
  } catch {
    throw fail("unreadable");
  }
  return new Blob([data]);
}

export async function readClipboardImage() {
  const image = await Neutralino.clipboard.readImage();
  if (!image || !image.width || !image.height) throw fail("empty-clipboard");
  const rgba = clipboardToRgba(image);
  return rgbaToPngBlob(rgba, image.width, image.height);
}
