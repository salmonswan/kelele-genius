// The answers an applicant gives only for review: they never appear on the
// public profile. They live at creators/{id}/application/current, which only
// the owner and admins can read, for the same reason reviewer notes live
// outside the creator document: every read path that returns a creator
// would otherwise serialise them to strangers.
export interface CreatorApplication {
  references: string;
  comments: string;
  certificates: string;
  heardAbout: string;
  // Gallery pictures the applicant marked as made with AI, by image URL.
  aiImageUrls: string[];
  // When the applicant last ticked the terms box and saved. Null for a
  // record saved before the box existed.
  termsAcceptedAt: string | null;
}

export const APPLICATION_TEXT_MAX = 1000;

export const EMPTY_APPLICATION: CreatorApplication = {
  references: "",
  comments: "",
  certificates: "",
  heardAbout: "",
  aiImageUrls: [],
  termsAcceptedAt: null,
};

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export function applicationFromMap(data: Record<string, unknown>): CreatorApplication {
  const at = data.termsAcceptedAt as { toDate?: () => Date } | undefined;
  return {
    references: str(data.references),
    comments: str(data.comments),
    certificates: str(data.certificates),
    heardAbout: str(data.heardAbout),
    aiImageUrls: Array.isArray(data.aiImageUrls)
      ? data.aiImageUrls.filter((u): u is string => typeof u === "string")
      : [],
    termsAcceptedAt: at?.toDate ? at.toDate().toISOString() : null,
  };
}
