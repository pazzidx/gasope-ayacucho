import { z } from "zod";

export const HUAMANGA_DISTRICTS = [
  "Ayacucho",
  "Carmen Alto",
  "San Juan Bautista",
  "Jesús Nazareno",
  "Andrés Avelino Cáceres Dorregaray",
] as const;

export const huamangaDistrictSchema = z.enum(HUAMANGA_DISTRICTS, {
  message: "Selecciona uno de los 5 distritos metropolitanos de Huamanga.",
});

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Ingresa tu nombre completo (mínimo 2 caracteres).")
    .max(100, "El nombre completo no puede superar los 100 caracteres."),
  preferredDistrict: z
    .union([huamangaDistrictSchema, z.literal("")])
    .transform((val) => (val === "" ? null : val)),
});

export const ownerStationEditSchema = z.object({
  stationId: z.string().uuid("Identificador de estación inválido."),
  name: z
    .string()
    .trim()
    .min(3, "El nombre de la estación debe tener al menos 3 caracteres.")
    .max(120, "El nombre de la estación no puede superar los 120 caracteres."),
  brand: z
    .string()
    .trim()
    .max(60, "La marca comercial no puede superar los 60 caracteres.")
    .transform((val) => (val === "" ? null : val)),
  address: z
    .string()
    .trim()
    .min(5, "Ingresa una dirección válida (mínimo 5 caracteres).")
    .max(200, "La dirección no puede superar los 200 caracteres."),
  district: huamangaDistrictSchema,
  phone: z
    .string()
    .trim()
    .max(20, "El teléfono no puede superar los 20 caracteres.")
    .refine(
      (val) => val === "" || /^[0-9+\-\s()]{6,20}$/.test(val),
      "Ingresa un número de teléfono válido (6 a 20 caracteres)."
    )
    .transform((val) => (val === "" ? null : val)),
});

export const upsertFuelPriceSchema = z.object({
  stationId: z.string().uuid("Identificador de estación inválido."),
  fuelType: z.enum(["REGULAR", "PREMIUM", "DIESEL", "GLP", "GNV"], {
    message: "Selecciona un tipo de combustible válido.",
  }),
  price: z.coerce
    .number()
    .finite("Ingresa un precio numérico válido.")
    .positive("El precio debe ser mayor a S/ 0.00.")
    .max(200, "El precio no puede superar S/ 200.00."),
  inStock: z.boolean(),
});

export type UpdateProfileValues = z.infer<typeof updateProfileSchema>;
export type OwnerStationEditValues = z.infer<typeof ownerStationEditSchema>;
export type UpsertFuelPriceValues = z.infer<typeof upsertFuelPriceSchema>;
