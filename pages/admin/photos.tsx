import { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "../api/auth/[...nextauth]";
import NavBar from "@/components/NavBar";
import Head from "next/head";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import exifr from "exifr";

interface AdminPhoto {
  id: string;
  url: string;
  takenAt: string | null;
}

interface UploadStatus {
  name: string;
  state: "working" | "done" | "error";
  message?: string;
}

const MAX_DIMENSION = 2400;

// Shrink in the browser so the upload fits Vercel's 4.5 MB request limit.
// Drawing to a canvas also drops all metadata; the server strips it again.
const shrinkToJpeg = async (file: File): Promise<Blob> => {
  // An <img> drawn to a canvas is auto-rotated per its EXIF orientation.
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Could not encode image"))),
        "image/jpeg",
        0.85
      )
    );
  } catch {
    throw new Error("This browser can't read that image format (HEIC? try JPEG/PNG)");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

// When the photo was taken: EXIF if present, otherwise the file's date.
const readTakenAt = async (file: File): Promise<Date> => {
  try {
    const exif = await exifr.parse(file, ["DateTimeOriginal", "CreateDate"]);
    const date = exif?.DateTimeOriginal || exif?.CreateDate;
    if (date instanceof Date && !isNaN(date.getTime())) return date;
  } catch {
    // fall through
  }
  return new Date(file.lastModified);
};

export default function AdminPhotos() {
  const [photos, setPhotos] = useState<AdminPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploads, setUploads] = useState<UploadStatus[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadPhotos = useCallback(async () => {
    try {
      const res = await fetch("/api/photos");
      if (!res.ok) throw new Error();
      setPhotos(await res.json());
    } catch {
      setPhotos([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPhotos();
  }, [loadPhotos]);

  const setStatus = (index: number, status: Partial<UploadStatus>) =>
    setUploads((prev) => prev.map((u, i) => (i === index ? { ...u, ...status } : u)));

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    setUploads(list.map((f) => ({ name: f.name, state: "working" as const })));
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      try {
        const takenAt = await readTakenAt(file);
        const body = await shrinkToJpeg(file);
        const res = await fetch(
          `/api/photos?takenAt=${encodeURIComponent(takenAt.toISOString())}`,
          { method: "POST", headers: { "Content-Type": "image/jpeg" }, body }
        );
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || `Upload failed (${res.status})`);
        }
        setStatus(i, { state: "done" });
      } catch (err: any) {
        setStatus(i, { state: "error", message: err?.message || "Upload failed" });
      }
    }
    if (inputRef.current) inputRef.current.value = "";
    loadPhotos();
  };

  const updateDate = async (photo: AdminPhoto, value: string) => {
    if (!value) return;
    const takenAt = new Date(`${value}T12:00:00`).toISOString();
    setPhotos((prev) => prev.map((p) => (p.id === photo.id ? { ...p, takenAt } : p)));
    await fetch(`/api/photos/${photo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ takenAt }),
    });
  };

  const deletePhoto = async (photo: AdminPhoto) => {
    if (!window.confirm("Delete this photo? This can't be undone.")) return;
    const res = await fetch(`/api/photos/${photo.id}`, { method: "DELETE" });
    if (res.ok) setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
    else window.alert("Delete failed");
  };

  return (
    <>
      <Head>
        <title>Manage Photos</title>
      </Head>
      <NavBar />
      <div className="min-h-screen bg-white pt-24 dark:bg-dark-900">
        <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-center justify-between">
            <h1 className="text-2xl font-bold text-primary-900 dark:text-primary-400">
              Photos
            </h1>
            <Link href="/admin" className="text-sm text-primary-700 hover:underline dark:text-primary-400">
              ← Back to dashboard
            </Link>
          </div>

          <div className="mb-8 rounded-lg border border-dashed border-gray-300 p-6 dark:border-gray-600">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => handleFiles(e.target.files)}
              className="block w-full text-sm text-gray-700 dark:text-gray-300"
            />
            <p className="mt-2 text-xs text-gray-500">
              Photos are resized to {MAX_DIMENSION}px and all metadata (GPS, camera, timestamps) is
              removed before storage. The date taken is read first and kept so photos sort correctly.
            </p>
            {uploads.length > 0 && (
              <ul className="mt-4 space-y-1 text-sm">
                {uploads.map((u, i) => (
                  <li
                    key={i}
                    className={
                      u.state === "error"
                        ? "text-red-600 dark:text-red-400"
                        : "text-gray-700 dark:text-gray-300"
                    }
                  >
                    {u.state === "working" ? "⏳" : u.state === "done" ? "✓" : "✕"} {u.name}
                    {u.message ? ` — ${u.message}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {loading ? (
            <p className="text-gray-600 dark:text-gray-300">Loading photos...</p>
          ) : photos.length === 0 ? (
            <p className="text-gray-600 dark:text-gray-300">No photos yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {photos.map((photo) => (
                <div key={photo.id} className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                  <div className="flex items-center justify-between gap-2 p-2">
                    <input
                      type="date"
                      value={photo.takenAt ? photo.takenAt.slice(0, 10) : ""}
                      onChange={(e) => updateDate(photo, e.target.value)}
                      className="w-full rounded border border-gray-300 bg-white px-1 py-0.5 text-xs dark:border-gray-600 dark:bg-dark-800 dark:text-white"
                    />
                    <button
                      onClick={() => deletePhoto(photo)}
                      className="text-xs text-red-600 hover:underline dark:text-red-400"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async (context) => {
  const session = await getServerSession(context.req, context.res, authOptions);
  if (!session) {
    return { redirect: { destination: "/auth/signin", permanent: false } };
  }
  return { props: { session } };
};
