export type UserRole = "finder" | "creative" | "admin";

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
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
  return {
    uid,
    name: typeof data.name === "string" ? data.name : "",
    email: typeof data.email === "string" ? data.email : "",
    role,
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
    initials: u.initials,
    bookmarks: u.bookmarks,
  };
}

export const guestUser: AppUser = {
  uid: "guest",
  name: "Guest",
  email: "",
  role: "finder",
  initials: "G",
  bookmarks: [],
  isGuest: true,
};
