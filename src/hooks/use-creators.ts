"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  subscribeAllCreators,
  subscribeCreators,
  subscribeMyCreators,
  subscribeReviewCreators,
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
  // A refused or failed list must not look like an empty one, so the
  // subscription's own error is kept and handed back.
  const [subError, setSubError] = useState<unknown>(null);

  // The list arrives through the subscription below, which writes it into
  // the cache. The query never fetches by itself: if it did, it would answer
  // at once with an empty list, and "still loading" would read as "there is
  // nothing", which is what a reviewer used to see for a moment.
  const { data, error } = useQuery<Creator[]>({
    queryKey: key,
    queryFn: () => [],
    staleTime: Infinity,
    enabled: false,
  });

  useEffect(() => {
    if (!enabled) return;
    const unsub = subscribe(
      (creators) => {
        setSubError(null);
        queryClient.setQueryData<Creator[]>(key, creators);
      },
      (err) => {
        // eslint-disable-next-line no-console
        console.error("creators subscription error", err);
        setSubError(err);
      },
    );
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, enabled, JSON.stringify(key)]);

  // Loading until the first list or the first error arrives.
  const isLoading = enabled && data === undefined && !subError;
  return { creators: data ?? [], isLoading, error: error ?? subError };
}

/** Verified, public creators. Safe for signed-out visitors. */
export function useCreators(): Result {
  return useCreatorSubscription(["creators", "public"], subscribeCreators);
}

/** Every creator. Admins only: the rule refuses anyone else. */
export function useAllCreators(enabled = true): Result {
  return useCreatorSubscription(["creators", "all"], subscribeAllCreators, enabled);
}

/** The applications in a peer reviewer's categories. */
export function useReviewCreators(
  categories: readonly string[],
  enabled = true,
): Result {
  const sorted = [...categories].sort();
  return useCreatorSubscription(
    ["creators", "review", ...sorted],
    (onNext, onError) => subscribeReviewCreators(sorted, onNext, onError),
    enabled,
  );
}

/** The signed-in user's own creator record, whatever its status. */
export function useMyCreator(uid: string | null | undefined): {
  creator: Creator | null;
  isLoading: boolean;
  error: unknown;
} {
  const { creators, isLoading, error } = useCreatorSubscription(
    ["creators", "mine", uid ?? "none"],
    (onNext, onError) => subscribeMyCreators(uid ?? "", onNext, onError),
    Boolean(uid),
  );
  return { creator: creators[0] ?? null, isLoading, error };
}
