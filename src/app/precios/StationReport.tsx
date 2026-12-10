"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { stationReportTopics } from "@/lib/release-2/public-data";
import type { StationReportTopic } from "@/types/database";

export default function StationReport({ stationId }: { stationId: string }) {
  const [message, setMessage] = useState("");
  const [signIn, setSignIn] = useState(false);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const topic = data.get("topic");
    const notes = String(data.get("notes") ?? "").trim();
    if (typeof topic !== "string" || !Object.hasOwn(stationReportTopics, topic) || notes.length < 10 || notes.length > 500) {
      setMessage("Elige el dato y describe la corrección con al menos 10 caracteres.");
      return;
    }
    setSending(true);
    setMessage("");
    setSignIn(false);
    try {
      const client = createClient();
      const auth = await client.auth.getUser();
      if (!auth.data.user) { setSignIn(true); return; }
      const result = await client.rpc("report_release_2_station", { target: stationId, report_topic: topic as StationReportTopic, notes });
      if (result.error) setMessage(result.error.code === "42501" ? "Usa una cuenta de conductor para reportar datos." : "No se pudo enviar el reporte.");
      else if (result.data > 0) setMessage(`Podrás enviar otro reporte dentro de ${result.data} min.`);
      else { form.reset(); setMessage("Reporte registrado para revisión."); }
    } catch {
      setMessage("No se pudo conectar. Intenta de nuevo.");
    } finally { setSending(false); }
  }

  return <details className="rounded-xl border border-slate-200 p-3">
    <summary className="cursor-pointer text-sm font-semibold text-teal-800">Reportar información incorrecta</summary>
    <form className="mt-3 space-y-2" onSubmit={submit}>
      <label className="gas-field">Dato a corregir<select name="topic">
        {Object.entries(stationReportTopics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label className="gas-field">¿Qué dato observaste?<textarea name="notes" required minLength={10} maxLength={500} rows={3} /></label>
      <button className="gas-button" disabled={sending}>{sending ? "Enviando…" : "Enviar reporte"}</button>
    </form>
    {signIn && <Link className="text-sm font-semibold text-teal-800 underline" href={`/login?next=${encodeURIComponent(`/precios?estacion=${stationId}`)}`}>Inicia sesión para participar</Link>}
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
  </details>;
}
