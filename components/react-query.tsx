"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import type {
  PersistedClient,
  Persister,
} from "@tanstack/react-query-persist-client";
import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { Either } from "effect";
import type { ReactNode } from "react";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 60 * 24,
    },
  },
});

const LS_KEY = "inspace:queries";

// Browsers can block localStorage outright (Safari ITP / "block all cookies",
// Firefox strict mode) — every access throws. Persistence is best-effort;
// never let it surface as an unhandled error.
export const localStoragePersister: Persister = {
  persistClient: async (client: PersistedClient) => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(client));
    } catch {}
  },

  restoreClient: async () => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      const output = Either.try(
        () => JSON.parse(raw as string) as PersistedClient,
      );

      return Either.match(output, {
        onRight: (parsed) => parsed,
        onLeft: () => undefined,
      });
    } catch {
      return undefined;
    }
  },

  removeClient: async () => {
    try {
      localStorage.removeItem(LS_KEY);
    } catch {}
  },
};

if (typeof window !== "undefined") {
  persistQueryClient({
    queryClient,
    persister: localStoragePersister,
    maxAge: 1000 * 60 * 60 * 24,
  });
}

export function QueryProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
