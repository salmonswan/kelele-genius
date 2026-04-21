"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { subscribeCreators } from "@/lib/firestore/creators";
import type { Creator } from "@/types/creator";

const QUERY_KEY = ["creators"] as const;

export function useCreators(): {
  creators: Creator[];
  isLoading: boolean;
  error: unknown;
} {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery<Creator[]>({
    queryKey: QUERY_KEY,
    // React Query needs a queryFn even though onSnapshot feeds the cache.
    // We return the existing cache (or empty) so the query resolves once
    // the subscription provides the first snapshot.
    queryFn: () =>
      Promise.resolve(
        queryClient.getQueryData<Creator[]>(QUERY_KEY) ?? [],
      ),
    staleTime: Infinity,
  });

  useEffect(() => {
    const unsub = subscribeCreators(
      (creators) => queryClient.setQueryData<Creator[]>(QUERY_KEY, creators),
      (err) => {
        // eslint-disable-next-line no-console
        console.error("creators subscription error", err);
      },
    );
    return unsub;
  }, [queryClient]);

  return { creators: data ?? [], isLoading, error };
}
