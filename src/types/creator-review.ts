export type CreatorReview = {
  reviewNotes: string;
  reviewedBy: string;
  reviewedAt: string;
  reapplyAfter: string;
};

const EMPTY: CreatorReview = {
  reviewNotes: "",
  reviewedBy: "",
  reviewedAt: "",
  reapplyAfter: "",
};

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/**
 * Reads the four reviewer fields off a creator-shaped object. Used as the
 * fallback for records the migration has not moved yet, and nowhere else once
 * it has run.
 */
export function reviewFromCreator(
  creator: Record<string, unknown>,
): CreatorReview {
  return {
    reviewNotes: str(creator.reviewNotes),
    reviewedBy: str(creator.reviewedBy),
    reviewedAt: str(creator.reviewedAt),
    reapplyAfter: str(creator.reapplyAfter),
  };
}

export const EMPTY_REVIEW = EMPTY;
