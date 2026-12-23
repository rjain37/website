import { useEffect, useState } from 'react';
import PageLayout from "@/layouts/PageLayout";
import useColorMode from "@/hooks/useColorMode";
import colorModes from "@/utils/colorModes";
import Image from "next/image";
import PhotoModal from "@/components/PhotoModal";
import { firestore } from '@/lib/firebase/firebaseAdmin';

interface Photo {
  id: string;
  url: string;
}

interface PhotoProps {
  photos: Photo[];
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
              key={photo.id}
              className="relative aspect-square overflow-hidden rounded-lg shadow-md hover:shadow-lg transition-shadow cursor-pointer"
              onClick={() => setSelectedPhoto(photo.url)}
            >
              <Image
                src={photo.url}
                alt={`Photo ${index + 1}`}
                fill
                sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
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

// Photos live in Vercel Blob; Firestore holds each photo's URL and the date it
// was taken. Re-checked every minute, so new uploads appear without a redeploy.
export async function getStaticProps() {
  try {
    const snapshot = await firestore
      .collection('photos')
      .orderBy('takenAt', 'desc')
      .get();
    const photos: Photo[] = snapshot.docs.map((doc) => ({
      id: doc.id,
      url: doc.data().url as string,
    }));
    return { props: { photos }, revalidate: 60 };
  } catch (error) {
    console.error('Error fetching photos:', error);
    return { props: { photos: [] }, revalidate: 10 };
  }
}

export default Photos;
