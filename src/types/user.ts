// What an account IS ("role") and what it MAY DO ("isAdmin",
// "reviewCategories") are separate. A reviewer holds a list of talent
// categories and may open only applications whose main skill is in it.
// "isReviewer" is worked out, never stored: an admin, or a list that is
// not empty. "admin" is still read as a role for records the migration has
// not moved yet; nothing writes it any more.
export type UserRole = "finder" | "creative" | "admin";

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  isReviewer: boolean;
  isAdmin: boolean;
  reviewCategories: string[];
  initials: string;
  bookmarks: string[];
  isGuest?: boolean;
}

export function buildInitials(name: string): string {
  const parts = name.split(" ").filter((w) => w.length > 0);
  if (parts.length === 0) return "?";
  return parts.map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

function stringList(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string" && x.length > 0)
    : [];
}

export function userFromFirestore(
  uid: string,
  data: Record<string, unknown>,
): AppUser {
  const roleRaw = typeof data.role === "string" ? data.role : "finder";
  const role: UserRole =
    roleRaw === "admin" || roleRaw === "creative" || roleRaw === "finder"
      ? roleRaw
      : "finder";
  // An old record carries its power in the role. Both are read while the two
  // live side by side, so a deploy never locks an admin out.
  const isAdmin = data.isAdmin === true || role === "admin";
  const reviewCategories = stringList(data.reviewCategories);
  return {
    uid,
    name: typeof data.name === "string" ? data.name : "",
    email: typeof data.email === "string" ? data.email : "",
    role,
    isReviewer: isAdmin || reviewCategories.length > 0,
    isAdmin,
    reviewCategories,
    initials: typeof data.initials === "string" ? data.initials : "",
    bookmarks: stringList(data.bookmarks),
  };
}

// Powers are never written from the browser. Only the server route in
// src/lib/people/server.ts writes isAdmin and reviewCategories.
export function userToFirestore(u: Omit<AppUser, "uid" | "isGuest">) {
  return {
    name: u.name,
    email: u.email,
    role: u.role,
    initials: u.initials,
    bookmarks: u.bookmarks,
  };
}

export const guestUser: AppUser = {
  uid: "guest",
  name: "Guest",
  email: "",
  role: "finder",
  isReviewer: false,
  isAdmin: false,
  reviewCategories: [],
  initials: "G",
  bookmarks: [],
  isGuest: true,
};
