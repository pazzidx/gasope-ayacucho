"use client";

import { useState } from "react";

interface UserAvatarProps {
  avatarUrl?: string | null;
  initials: string;
  fullName: string;
  size?: "sm" | "md" | "lg";
}

const SIZE_CLASSES = {
  sm: "h-9 w-9 text-xs",
  md: "h-12 w-12 text-sm",
  lg: "h-14 w-14 text-base",
} as const;

export function UserAvatar({
  avatarUrl,
  initials,
  fullName,
  size = "md",
}: UserAvatarProps) {
  const [imageError, setImageError] = useState(false);

  if (avatarUrl && !imageError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={`Avatar de ${fullName}`}
        referrerPolicy="no-referrer"
        onError={() => setImageError(true)}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-2xl border border-[#E2E8F0] object-cover shadow-xs`}
      />
    );
  }

  return (
    <span
      aria-label={`Iniciales de ${fullName}`}
      className={`${SIZE_CLASSES[size]} flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0F766E] to-[#0F172A] font-bold tracking-wide text-white shadow-xs`}
    >
      {initials}
    </span>
  );
}
