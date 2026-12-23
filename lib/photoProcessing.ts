import sharp from "sharp";
import exifr from "exifr";

export const MAX_PHOTO_DIMENSION = 2400;

/**
 * Re-encode a photo for the site. This is the privacy guarantee: sharp drops
 * ALL metadata (GPS, camera/phone model, serial numbers, timestamps, software,
 * thumbnails, XMP, ...) unless it's explicitly asked to keep it, and we never
 * ask. EXIF orientation is baked into the pixels first so photos stay upright.
 */
export const processPhoto = async (input: Buffer) => {
  const { data, info } = await sharp(input)
    .rotate()
    .resize({
      width: MAX_PHOTO_DIMENSION,
      height: MAX_PHOTO_DIMENSION,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

/** When the photo was taken, from EXIF, if the file still has it. */
export const readTakenAt = async (input: Buffer): Promise<Date | null> => {
  try {
    const exif = await exifr.parse(input, ["DateTimeOriginal", "CreateDate"]);
    const date = exif?.DateTimeOriginal || exif?.CreateDate;
    return date instanceof Date && !isNaN(date.getTime()) ? date : null;
  } catch {
    return null;
  }
};
