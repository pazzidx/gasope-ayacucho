import { Suspense } from "react";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { RegisterForm } from "@/components/auth/RegisterForm";

function RegisterFormSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-hidden="true">
      <div className="grid grid-cols-2 gap-3">
        <div className="h-28 rounded-2xl bg-[#16261F]" />
        <div className="h-28 rounded-2xl bg-[#16261F]" />
      </div>
      <div className="h-11 rounded-xl bg-[#16261F]" />
      <div className="h-11 rounded-xl bg-[#16261F]" />
      <div className="h-11 rounded-xl bg-[#16261F]" />
      <div className="h-11 rounded-xl bg-[#1F362C]" />
    </div>
  );
}

export default function RegisterPage() {
  return (
    <AuthSplitLayout
      badgeText="Registro multirol"
      title="Crea tu cuenta en GASOPE"
      subtitle="Selecciona tu rol y regístrate en segundos con Google o correo electrónico."
    >
      <Suspense fallback={<RegisterFormSkeleton />}>
        <RegisterForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
