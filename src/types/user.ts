// What an account IS ("role") and what it MAY DO ("isReviewer", "isAdmin")
// are separate. They used to be one word, so making a reviewer an admin took
// away their creator dashboard, and a peer reviewer could not hold a profile
// at all. "admin" is still read as a role for records the migration has not
// moved yet; nothing writes it any more.
export type UserRole = "finder" | "creative" | "admin";

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  isReviewer: boolean;
  isAdmin: boolean;
  initials: string;
  bookmarks: string[];
  isGuest?: boolean;
}

export function buildInitials(name: string): string {
  const parts = name.split(" ").filter((w) => w.length > 0);
  if (parts.length === 0) return "?";
  return parts.map((w) => w[0]).slice(0, 2).join("").toUpperCase();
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
  // An old record carries its powers in the role. Both are read while the two
  // live side by side, so a deploy never locks an admin out.
  const isAdmin = data.isAdmin === true || role === "admin";
  return {
    uid,
    name: typeof data.name === "string" ? data.name : "",
    email: typeof data.email === "string" ? data.email : "",
    role,
    isReviewer: data.isReviewer === true || isAdmin,
    isAdmin,
    initials: typeof data.initials === "string" ? data.initials : "",
    bookmarks: Array.isArray(data.bookmarks)
      ? (data.bookmarks as unknown[]).filter(
          (x): x is string => typeof x === "string",
        )
      : [],
  };
}

export function userToFirestore(u: Omit<AppUser, "uid" | "isGuest">) {
  return {
    name: u.name,
    email: u.email,
    role: u.role,
    isReviewer: u.isReviewer,
    isAdmin: u.isAdmin,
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
  initials: "G",
  bookmarks: [],
  isGuest: true,
};
