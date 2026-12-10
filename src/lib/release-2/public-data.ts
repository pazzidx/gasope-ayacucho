import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, SealState } from "@/types/database";
import { FUELS } from "@/lib/fuel-prices/comparator";

export const stationReportTopics = {
  IDENTIDAD: "Nombre o identidad",
  UBICACION: "Dirección o ubicación",
  HORARIO: "Horario",
  SERVICIOS: "Servicios o pagos",
  FOTOGRAFIA: "Fotografía",
  OTRO: "Otro dato",
} as const;

export const adCategories = {
  TALLER: "Taller mecánico",
  AUTOPARTES: "Autopartes",
  LLANTERIA: "Llantería",
  LUBRICENTRO: "Lubricentro",
  LAVADERO: "Lavadero",
  GRUA: "Servicio de grúa",
  OTRO: "Otro servicio",
} as const;

export const sealLabels: Record<SealState, string> = {
  VIGENTE: "Sello Grifo de Precio Transparente",
  SUSPENDIDO: "Sello suspendido",
  SIN_VERIFICAR: "Identidad pendiente de verificación",
  PRECIOS_DESACTUALIZADOS: "Precios desactualizados o sin disponibilidad",
  SIN_CONFIRMACIONES: "Confirmaciones insuficientes",
  CON_REPORTES: "Discrepancias pendientes de revisión",
};

const times = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const week = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;
export const hoursSchema = z.partialRecord(z.enum(week), z.union([
  z.literal("closed"),
  z.object({ open: times, close: times }).refine(({ open, close }) => open !== close),
]));

export const stationDetails = z.object({
  id: z.uuid(), name: z.string(), address: z.string(), district: z.string(),
  latitude: z.number(), longitude: z.number(), hours: hoursSchema.catch({}),
  services: z.array(z.string()).catch([]), payment_methods: z.array(z.string()),
  source: z.string().nullable(), seal: z.enum(sealLabelsKeys()),
  prices: z.array(z.object({
    fuel: z.enum(FUELS), price: z.number(), in_stock: z.boolean(), updated_at: z.string(),
    confirmation_count: z.number(), last_confirmation: z.string().nullable(),
    indicator: z.enum(["CONFIRMADO", "PENDIENTE", "DESACTUALIZADO"]),
  })),
});

function sealLabelsKeys() {
  return ["VIGENTE", "SUSPENDIDO", "SIN_VERIFICAR", "PRECIOS_DESACTUALIZADOS", "SIN_CONFIRMACIONES", "CON_REPORTES"] as const;
}

export const mediaBucket = "gasope-media";
const imageTypes = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

export async function uploadPhoto(client: SupabaseClient<Database>, folder: string, file: File) {
  const extension = imageTypes[file.type as keyof typeof imageTypes];
  if (!extension || file.size === 0 || file.size > 5 * 1024 * 1024) {
    throw new Error("Elige una foto JPG, PNG o WebP de hasta 5 MB.");
  }
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const valid = extension === "jpg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : extension === "png" ? [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)
    : String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (!valid) throw new Error("El archivo no coincide con un formato de imagen admitido.");
  const { error } = await client.storage.from(mediaBucket).upload(`${folder}/${crypto.randomUUID()}.${extension}`, file);
  if (error) throw new Error("No se pudo guardar la fotografía. Revisa el acceso y vuelve a intentar.");
}

export async function loadPhotos(client: SupabaseClient<Database>, folder: string) {
  const bucket = client.storage.from(mediaBucket);
  const { data, error } = await bucket.list(folder, { limit: 50, sortBy: { column: "name", order: "asc" } });
  if (error) throw error;
  const paths = data.filter(item => /\.(jpg|png|webp)$/.test(item.name)).map(item => `${folder}/${item.name}`);
  if (!paths.length) return [];
  const signed = await bucket.createSignedUrls(paths, 300);
  if (signed.error) throw signed.error;
  return signed.data.flatMap((item, index) => item.signedUrl ? [{ path: paths[index], url: item.signedUrl }] : []);
}

export function googleDirections(destination: { latitude: number; longitude: number }, origin?: { latitude: number; longitude: number } | null) {
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("destination", `${destination.latitude},${destination.longitude}`);
  if (origin) url.searchParams.set("origin", `${origin.latitude},${origin.longitude}`);
  url.searchParams.set("travelmode", "driving");
  return url.href;
}
