import { Suspense } from "react";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { LoginForm } from "@/components/auth/LoginForm";

function LoginFormSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-hidden="true">
      <div className="h-11 rounded-xl bg-[#16261F]" />
      <div className="h-4 w-32 mx-auto rounded bg-[#16261F]" />
      <div className="h-11 rounded-xl bg-[#16261F]" />
      <div className="h-11 rounded-xl bg-[#16261F]" />
      <div className="h-11 rounded-xl bg-[#1F362C]" />
    </div>
  );
}

export default function LoginPage() {
  return (
    <AuthSplitLayout
      badgeText="Acceso multirol"
      title="Bienvenido de vuelta"
      subtitle="Ingresa con Google o tu correo para continuar según tu perfil."
    >
      <Suspense fallback={<LoginFormSkeleton />}>
        <LoginForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
