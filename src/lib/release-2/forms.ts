import { z } from "zod";
import { HUAMANGA_DISTRICTS } from "@/lib/validations/rbac";

export const districtField = z.enum(HUAMANGA_DISTRICTS);
export const text = (min: number, max: number) => z.string().trim().min(min).max(max);
export const optional = (max: number) => text(0, max).transform(value => value || null);
export const numeric = (min: number, max: number) => z.string().trim().min(1).transform(Number).pipe(z.number().min(min).max(max));
export const money = z.string().trim().regex(/^\d{1,4}(\.\d{1,2})?$/).transform(Number).pipe(z.number().min(0.01).max(9999.99));
export const latitude = numeric(-13.6, -12.7);
export const longitude = numeric(-74.7, -73.7);
export const phone = z.string().trim().regex(/^(\+?[0-9][0-9 -]{5,19})?$/).transform(value => value || null);
export const fail = (message: string) => ({ ok: false, message });
export const succeed = (message: string) => ({ ok: true, message });

export function formValues(data: FormData) {
  return Object.fromEntries(Array.from(data.entries()).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}
