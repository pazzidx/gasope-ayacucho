"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { loadPhotos, mediaBucket, uploadPhoto } from "@/lib/release-2/public-data";

export function PhotoManager({ folder }: { folder: string }) {
  const [photos, setPhotos] = useState<Awaited<ReturnType<typeof loadPhotos>>>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const data = await loadPhotos(createClient(), folder);
        if (active) setPhotos(data);
      } catch {
        if (active) setMessage("No se pudieron cargar las fotografías.");
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 240_000);
    return () => { active = false; clearInterval(timer); };
  }, [folder, revision]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("photo");
    if (!(file instanceof File)) return;
    setBusy(true);
    setMessage("");
    try {
      await uploadPhoto(createClient(), folder, file);
      form.reset();
      setRevision(value => value + 1);
      setMessage("Fotografía guardada.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo cargar la fotografía.");
    } finally { setBusy(false); }
  }

  async function remove(path: string) {
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await createClient().storage.from(mediaBucket).remove([path]);
      if (error || !data?.length) throw new Error("No se pudo retirar la fotografía.");
      setRevision(value => value + 1);
      setMessage("Fotografía retirada.");
    } catch {
      setMessage("No se pudo retirar la fotografía.");
    } finally { setBusy(false); }
  }

  return <div className="space-y-3">
    <form className="space-y-2" onSubmit={upload}>
      <label className="gas-field">Fotografía JPG, PNG o WebP (hasta 5 MB)
        <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required disabled={busy} />
      </label>
      <button className="gas-button" disabled={busy}>{busy ? "Procesando…" : "Subir fotografía"}</button>
    </form>
    {photos?.length ? <ul className="flex flex-wrap gap-2">
      {photos.map(({ path, url }, index) => <li key={path} className="grid gap-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="h-20 w-28 rounded-lg object-cover" src={url} alt={`Fotografía ${index + 1}`} />
        <button className="gas-button" disabled={busy} onClick={() => remove(path)} type="button">Retirar foto {index + 1}</button>
      </li>)}
    </ul> : photos && <p className="text-sm text-slate-600">Aún no hay fotografías.</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </div>;
}
