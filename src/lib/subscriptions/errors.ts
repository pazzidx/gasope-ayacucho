export interface PostgrestErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

export function logSupabaseSubscriptionError(
  operation: string,
  error: PostgrestErrorLike | null | undefined,
  status?: number
): void {
  const grantPattern = /\bGRANT (?:SELECT|INSERT) ON (?:TABLE )?public\.(?:subscriptions|gas_stations|profiles) TO (?:anon|authenticated)\b/i;
  const missingGrant = error?.code === "42501"
    ? grantPattern.exec(error.hint ?? "")?.[0] ?? null
    : null;
  const diagnostic = {
    operation,
    status: status ?? null,
    code: error?.code ?? null,
    permissionTarget:
      /^permission denied for (?:table (?:subscriptions|gas_stations|profiles)|schema public)$/i
        .exec(error?.message ?? "")?.[0] ?? null,
    missingGrant,
  };

  console.error(`[GASOPE][subscriptions] ${JSON.stringify(diagnostic)}`);
}

export function mapSubscriptionDatabaseError(
  operation: "load" | "stations" | "verify" | "insert",
  error: PostgrestErrorLike | null | undefined
): string {
  const code = error?.code;

  if (code === "42501") {
    return operation === "stations"
      ? "El servicio rechazó el acceso a tus estaciones. Contacta con soporte."
      : "El servicio rechazó el acceso a las suscripciones. Contacta con soporte.";
  }

  if (
    code === "42P01" ||
    code === "PGRST205" ||
    code === "42703" ||
    code === "PGRST204"
  ) {
    return operation === "stations"
      ? "La consulta de estaciones no se encuentra disponible. Contacta con soporte."
      : "La consulta de suscripciones no se encuentra disponible. Contacta con soporte.";
  }

  if (operation === "insert" && code === "23505") {
    return "Ya existe una suscripción activa o pendiente en este alcance. Recarga la página para ver su estado.";
  }

  switch (operation) {
    case "load":
      return "No pudimos cargar tus suscripciones en este momento por un error al consultar la base de datos.";
    case "stations":
      return "No pudimos cargar tus estaciones asociadas en este momento.";
    case "verify":
      return "No pudimos verificar el estado actual de tus suscripciones en la base de datos.";
    case "insert":
    default:
      return "No se pudo registrar la solicitud de suscripción en la base de datos.";
  }
}
