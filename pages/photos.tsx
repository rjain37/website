import { useEffect, useState } from 'react';
import PageLayout from "@/layouts/PageLayout";
import useColorMode from "@/hooks/useColorMode";
import colorModes from "@/utils/colorModes";
import Image from "next/image";
import PhotoModal from "@/components/PhotoModal";
import fs from 'fs';
import path from 'path';
import exifr from 'exifr';

interface PhotoProps {
  photos: string[];
}

const Photos = ({ photos }: PhotoProps) => {
  const { colorMode } = useColorMode();
  const darkMode = colorMode === colorModes.dark;
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

  return (
    <PageLayout>
      <div className={"mx-auto w-full max-w-6xl"}>
        <h1 className={"pt-12 text-4xl font-semibold"}>
          <code>ls /Photos</code>
        </h1>
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {photos.map((photo, index) => (
            <div
              key={index}
              className="relative aspect-square overflow-hidden rounded-lg shadow-md hover:shadow-lg transition-shadow cursor-pointer"
              onClick={() => setSelectedPhoto(`/photos/${photo}`)}
            >
              <Image
                src={`/photos/${photo}`}
                alt={`Photo ${index + 1}`}
                fill
                className="object-cover"
              />
            </div>
          ))}
        </div>

        {selectedPhoto && (
          <PhotoModal
            isOpen={!!selectedPhoto}
            onClose={() => setSelectedPhoto(null)}
            photoSrc={selectedPhoto}
          />
        )}
      </div>
    </PageLayout>
  );
};

// Manual dates for photos with missing/wrong metadata (filename -> ISO date).
// These take priority over EXIF.
const DATE_OVERRIDES: Record<string, string> = {
  'E1873474-8DEC-4825-AE84-BCE264680EC8.jpeg': '2026-05-15T12:00:00',
  'punta.jpg': '2024-04-15T12:00:00',
};

export async function getStaticProps() {
  const photosDirectory = path.join(process.cwd(), 'public/photos');
  const photoFiles = fs
    .readdirSync(photosDirectory)
    .filter((file) => /\.(jpe?g|png|webp|gif|avif|heic)$/i.test(file));

  // Sort by the date the photo was taken (EXIF), newest first.
  // Photos with no EXIF date fall back to the file's modified time.
  const dated = await Promise.all(
    photoFiles.map(async (file) => {
      const fullPath = path.join(photosDirectory, file);
      let taken: number | null = null;
      if (DATE_OVERRIDES[file]) {
        return { file, time: new Date(DATE_OVERRIDES[file]).getTime() };
      }
      try {
        const exif = await exifr.parse(fullPath, ['DateTimeOriginal', 'CreateDate']);
        const date = exif?.DateTimeOriginal || exif?.CreateDate;
        if (date instanceof Date && !isNaN(date.getTime())) taken = date.getTime();
      } catch {
        // unreadable metadata: use fallback below
      }
      return { file, time: taken ?? fs.statSync(fullPath).mtimeMs };
    })
  );

  dated.sort((a, b) => b.time - a.time || a.file.localeCompare(b.file));

  return {
    props: {
      photos: dated.map((d) => d.file),
    },
  };
}

export default Photos;
