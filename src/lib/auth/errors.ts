interface AuthErrorLike {
  code?: string;
  error_code?: string;
  message?: string;
  msg?: string;
  error_description?: string;
}

export function isEmailNotConfirmedError(
  error: AuthErrorLike | null | undefined
): boolean {
  if (!error) return false;
  const code = (error.code ?? error.error_code ?? "").toLowerCase();
  const message = (
    error.message ??
    error.msg ??
    error.error_description ??
    ""
  ).toLowerCase();

  return (
    code === "email_not_confirmed" ||
    message.includes("email not confirmed")
  );
}

export function mapAuthErrorMessage(error: AuthErrorLike | null | undefined): string {
  if (!error) {
    return "Ocurrió un error inesperado. Inténtalo nuevamente.";
  }

  const code = (error.code ?? error.error_code ?? "").toLowerCase();
  const message = (
    error.message ??
    error.msg ??
    error.error_description ??
    ""
  ).toLowerCase();

  if (
    code === "invalid_credentials" ||
    message.includes("invalid login credentials")
  ) {
    return "Correo o contraseña incorrectos. Verifica tus datos e inténtalo de nuevo.";
  }

  if (
    code === "email_not_confirmed" ||
    message.includes("email not confirmed")
  ) {
    return "Tu correo electrónico aún no ha sido confirmado. Revisa tu bandeja de entrada o carpeta de spam.";
  }

  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    message.includes("user already registered") ||
    message.includes("already been registered")
  ) {
    return "Ya existe una cuenta registrada con este correo electrónico. Intenta iniciar sesión.";
  }

  if (
    code === "weak_password" ||
    message.includes("password should be at least")
  ) {
    return "La contraseña debe tener al menos 6 caracteres.";
  }

  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    message.includes("rate limit") ||
    message.includes("too many requests")
  ) {
    return "Realizaste demasiados intentos seguidos. Espera unos minutos antes de volver a intentarlo.";
  }

  if (
    code === "signup_disabled" ||
    message.includes("signups not allowed")
  ) {
    return "El registro con correo se encuentra temporalmente deshabilitado.";
  }

  if (
    message.includes("unsupported provider") ||
    message.includes("provider is not enabled")
  ) {
    return "El acceso con Google aún no está habilitado en Supabase Auth. Activa el proveedor Google en Authentication > Providers o usa tu correo y contraseña.";
  }

  if (
    message.includes("redirect_uri") ||
    message.includes("redirect url") ||
    message.includes("invalid_request")
  ) {
    return "La URL de retorno de Google OAuth no coincide con la configuración de Supabase Auth. Verifica tus Redirect URLs.";
  }

  if (
    code === "validation_failed" ||
    message.includes("unable to validate email address")
  ) {
    return "El formato del correo electrónico no es válido.";
  }

  if (
    code === "access_denied" ||
    message.includes("access_denied") ||
    message.includes("cancel")
  ) {
    return "Se canceló el inicio de sesión con Google.";
  }

  return "No se pudo completar la autenticación. Inténtalo nuevamente en unos momentos.";
}

export function mapCallbackErrorParam(
  errorParam: string | null,
  errorDescription?: string | null
): string | null {
  if (!errorParam && !errorDescription) return null;

  const normalized = (errorParam ?? "").toLowerCase();
  const desc = (errorDescription ?? "").toLowerCase();

  if (
    normalized === "oauth_cancelled" ||
    normalized === "access_denied" ||
    desc.includes("access_denied")
  ) {
    return "Se canceló el acceso con Google. Puedes intentarlo nuevamente cuando quieras.";
  }

  if (
    desc.includes("unsupported provider") ||
    desc.includes("provider is not enabled")
  ) {
    return "El acceso con Google aún no está habilitado en Supabase Auth. Activa el proveedor Google o ingresa con correo y contraseña.";
  }

  if (normalized === "missing_code") {
    return "El enlace de verificación está incompleto o venció. Solicita uno nuevo.";
  }

  return "No pudimos completar el acceso con Google. Verifica la configuración OAuth e inténtalo nuevamente.";
}

export function readOAuthErrorFromHash(hash: string): {
  error: string | null;
  errorDescription: string | null;
} {
  if (!hash || !hash.startsWith("#")) {
    return { error: null, errorDescription: null };
  }

  const params = new URLSearchParams(hash.slice(1));
  return {
    error: params.get("error") ?? params.get("error_code"),
    errorDescription: params.get("error_description"),
  };
}
