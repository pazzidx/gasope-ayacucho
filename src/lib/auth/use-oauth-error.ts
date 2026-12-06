"use client";

import { useSyncExternalStore } from "react";
import {
  mapCallbackErrorParam,
  readOAuthErrorFromHash,
} from "@/lib/auth/errors";

function subscribeHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function getClientHashError(): string {
  const hashInfo = readOAuthErrorFromHash(window.location.hash);
  if (!hashInfo.error && !hashInfo.errorDescription) {
    return "";
  }
  return (
    mapCallbackErrorParam(hashInfo.error, hashInfo.errorDescription) ?? ""
  );
}

function getServerHashError(): string {
  return "";
}

export function useOAuthHashError(): string {
  return useSyncExternalStore(
    subscribeHash,
    getClientHashError,
    getServerHashError
  );
}
