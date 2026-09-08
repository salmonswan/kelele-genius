"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  subscribeAllCreators,
  subscribeCreators,
  subscribeMyCreators,
} from "@/lib/firestore/creators";
import type { Creator } from "@/types/creator";

type Result = { creators: Creator[]; isLoading: boolean; error: unknown };

// Distinct keys on purpose. The admin query returns a superset of the public
// one, and sharing a key would let whichever subscription fired last decide
// what every screen sees.
function useCreatorSubscription(
  key: readonly unknown[],
  subscribe: (
    onNext: (creators: Creator[]) => void,
    onError?: (e: unknown) => void,
  ) => () => void,
  enabled = true,
): Result {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery<Creator[]>({
    queryKey: key,
    queryFn: () =>
      Promise.resolve(queryClient.getQueryData<Creator[]>(key) ?? []),
    staleTime: Infinity,
    enabled,
  });

  useEffect(() => {
    if (!enabled) return;
    const unsub = subscribe(
      (creators) => queryClient.setQueryData<Creator[]>(key, creators),
      (err) => {
        // eslint-disable-next-line no-console
        console.error("creators subscription error", err);
      },
    );
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, enabled, JSON.stringify(key)]);

  return { creators: data ?? [], isLoading, error };
}

/** Verified, public creators. Safe for signed-out visitors. */
export function useCreators(): Result {
  return useCreatorSubscription(["creators", "public"], subscribeCreators);
}

/** Every creator. Admin screens only. */
export function useAllCreators(): Result {
  return useCreatorSubscription(["creators", "all"], subscribeAllCreators);
}

/** The signed-in user's own creator record, whatever its status. */
export function useMyCreator(uid: string | null | undefined): {
  creator: Creator | null;
  isLoading: boolean;
} {
  const { creators, isLoading } = useCreatorSubscription(
    ["creators", "mine", uid ?? "none"],
    (onNext, onError) => subscribeMyCreators(uid ?? "", onNext, onError),
    Boolean(uid),
  );
  return { creator: creators[0] ?? null, isLoading };
}
