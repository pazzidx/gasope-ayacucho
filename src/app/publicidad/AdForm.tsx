import { ReleaseForm } from "@/components/stations/ReleaseForm";
import { HUAMANGA_DISTRICTS } from "@/lib/validations/rbac";
import { adCategories } from "@/lib/release-2/public-data";
import type { RouteAdRow } from "@/types/database";
import { submitAd } from "./actions";

function localDate(value: string | null | undefined) {
  if (!value) return undefined;
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(value));
  const part = (key: string) => parts.find(item => item.type === key)?.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function AdForm({ existing }: { existing?: RouteAdRow }) {
  return <ReleaseForm action={submitAd} label={existing ? "Enviar cambios a revisión" : "Enviar solicitud"}>
    {existing && <input type="hidden" name="target" value={existing.id} />}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="gas-field">Nombre comercial<input name="ad_name" defaultValue={existing?.business_name} required minLength={3} maxLength={120} /></label>
      <label className="gas-field">Categoría<select name="ad_category" defaultValue={existing?.category}>{Object.entries(adCategories).map(([value, title]) => <option key={value} value={value}>{title}</option>)}</select></label>
      <label className="gas-field">Dirección<input name="ad_address" defaultValue={existing?.address} required minLength={5} maxLength={250} /></label>
      <label className="gas-field">Distrito<select name="ad_district" defaultValue={existing?.district}>{HUAMANGA_DISTRICTS.map(item => <option key={item}>{item}</option>)}</select></label>
      <label className="gas-field">Latitud<input name="ad_lat" defaultValue={existing?.latitude} type="number" step="any" required /></label>
      <label className="gas-field">Longitud<input name="ad_lng" defaultValue={existing?.longitude} type="number" step="any" required /></label>
      <label className="gas-field">Teléfono<input name="ad_phone" type="tel" maxLength={20} defaultValue={existing?.phone ?? ""} /></label>
      <label className="gas-field">WhatsApp con código de país<input name="ad_whatsapp" type="tel" inputMode="numeric" pattern="[1-9][0-9]{6,14}" maxLength={15} defaultValue={existing?.whatsapp ?? ""} /></label>
      <label className="gas-field">Horario de atención<input name="ad_hours" maxLength={160} defaultValue={existing?.hours_description ?? ""} /></label>
      <label className="gas-field">Promoción<input name="ad_promotion" maxLength={240} defaultValue={existing?.promotion ?? ""} /></label>
      <label className="gas-field">Inicio (hora de Perú)<input name="ad_starts" type="datetime-local" defaultValue={localDate(existing?.starts_at)} required /></label>
      <label className="gas-field">Vencimiento (hora de Perú)<input name="ad_ends" type="datetime-local" defaultValue={localDate(existing?.ends_at)} required /></label>
    </div>
    <label className="gas-field">Descripción<textarea name="ad_description" maxLength={500} rows={3} defaultValue={existing?.description ?? ""} /></label>
  </ReleaseForm>;
}
