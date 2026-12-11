// Standalone replacement for `@hatch/space-sdk/client` imports.
// Only the surface the Edie chatt client actually uses:
//   createActionClient, spaceQueryClient, SafeAreaTopScrim,
//   fileToBase64, bytesToBase64, ApiRequest, ApiResponse, SpaceActionError
import { QueryClient } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { callAction } from "../client-api";
import type { z } from "zod";
import type { Actions } from "../../server/src/actions";

export class SpaceActionError extends Error {
  status: number; code?: string;
  constructor(message: string, status = 400, code?: string) { super(message); this.status = status; this.code = code; }
}

export function bytesToBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function fileToBase64(file: Blob): Promise<{ dataBase64: string; mimeType: string }> {
  const buf = new Uint8Array(await file.arrayBuffer());
  return { dataBase64: bytesToBase64(buf), mimeType: file.type };
}

export const spaceQueryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 0, refetchOnWindowFocus: true },
    mutations: { retry: 0 },
  },
});

export function SafeAreaTopScrim({ backgroundColor, zIndex, className, style }: {
  backgroundColor?: CSSProperties["backgroundColor"]; zIndex?: CSSProperties["zIndex"]; className?: string; style?: CSSProperties;
}) {
  return (
    <div aria-hidden className={className} style={{ position: "fixed", top: 0, left: 0, right: 0, height: "env(safe-area-inset-top, 0px)", background: backgroundColor ?? "transparent", pointerEvents: "none", zIndex: zIndex ?? 40, ...style }} />
  );
}

export type ApiRequest<C extends Record<string, (args: never) => Promise<unknown>>, K extends keyof C> = Parameters<C[K]>[0];
export type ApiResponse<C extends Record<string, (args: never) => Promise<unknown>>, K extends keyof C> = Awaited<ReturnType<C[K]>>;

type ClientActionShape = { request: z.ZodType; response: z.ZodType };
export type ActionClient<A extends Record<string, ClientActionShape>> = {
  [K in keyof A]: (args: z.infer<A[K]["request"]>) => Promise<z.infer<A[K]["response"]>>;
};
export function createActionClient<A extends Record<string, ClientActionShape>>(): ActionClient<A> {
  return new Proxy({} as ActionClient<A>, {
    get(_t, prop: string) {
      if (prop === "then") return undefined;
      return (args: Record<string, unknown> = {}) => callAction(prop, args);
    },
  }) as ActionClient<A>;
}
export type { Actions };
