"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { auth } from "@/lib/firebase/client";
import { skillsList } from "@/lib/constants";
import { splitKnown } from "@/lib/people/decide";
import { FieldLabel } from "@/components/ui/field-label";

interface Person {
  uid: string;
  name: string;
  email: string;
  role: string;
  isAdmin: boolean;
  reviewCategories: string[];
}

type Filter = "everyone" | "admins" | "reviewers" | "none";

const FILTERS: [Filter, string][] = [
  ["everyone", "Everyone"],
  ["admins", "Admins"],
  ["reviewers", "Reviewers"],
  ["none", "No powers"],
];

async function callPeopleApi(path: string, method: "GET" | "PUT", body?: unknown) {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Your session has expired. Sign in again.");
  const res = await fetch(path, {
    method,
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[people] ${method} ${path} failed ${res.status}`, data);
    throw new Error(typeof data.error === "string" ? data.error : `Request failed (${res.status}).`);
  }
  return data;
}

function matches(p: Person, filter: Filter, needle: string): boolean {
  if (filter === "admins" && !p.isAdmin) return false;
  if (filter === "reviewers" && p.reviewCategories.length === 0) return false;
  if (filter === "none" && (p.isAdmin || p.reviewCategories.length > 0)) return false;
  if (!needle) return true;
  return `${p.name} ${p.email}`.toLowerCase().includes(needle);
}

export function PeoplePanel({ currentUid }: { currentUid: string }) {
  const queryClient = useQueryClient();
  const {
    data: people = [],
    isPending: loading,
    isFetching,
    error,
    refetch,
  } = useQuery<Person[]>({
    queryKey: ["people"],
    queryFn: async () => {
      const data = await callPeopleApi("/api/people", "GET");
      // An answer with no list is a failure, not an empty directory.
      if (!Array.isArray(data.people)) throw new Error("Could not load accounts.");
      return data.people;
    },
    // A refusal will not change on a second try, and the button retries.
    retry: false,
    // Powers may have been changed by another admin since the last visit.
    staleTime: 0,
  });
  const loadError = error
    ? error instanceof Error
      ? error.message
      : "Could not load accounts."
    : null;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("everyone");
  const [editingUid, setEditingUid] = useState<string | null>(null);

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return people.filter((p) => matches(p, filter, needle));
  }, [people, filter, search]);

  function saved(uid: string, change: { isAdmin: boolean; reviewCategories: string[] }) {
    queryClient.setQueryData<Person[]>(["people"], (prev) =>
      (prev ?? []).map((p) => (p.uid === uid ? { ...p, ...change } : p)),
    );
    setEditingUid(null);
  }

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-[360px]">
          <FieldLabel htmlFor="people-search">Search by name or email</FieldLabel>
          <input
            id="people-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="name or email"
            className="mt-1.5 w-full rounded-[10px] border border-kelele-gray-border px-3 py-2.5 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter accounts">
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={
                "px-3.5 py-1.5 rounded-full border text-[13px] font-semibold transition-colors " +
                (filter === value
                  ? "bg-kelele-dark border-kelele-dark text-white"
                  : "bg-white border-kelele-gray-border text-kelele-dark hover:bg-kelele-gray-light")
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 bg-white rounded-xl border border-kelele-gray-border overflow-hidden">
        {loading || (isFetching && loadError) ? (
          <div className="py-16 flex flex-col items-center gap-3 text-sm text-kelele-gray-mid">
            <div className="h-8 w-8 border-2 border-kelele-pink border-t-transparent rounded-full animate-spin" />
            Loading accounts
          </div>
        ) : loadError ? (
          <div className="py-12 text-center text-sm text-kelele-red">
            <p>{loadError}</p>
            <button type="button" onClick={() => void refetch()} className="mt-3 font-semibold underline">
              Try again
            </button>
          </div>
        ) : shown.length === 0 ? (
          <div className="py-12 text-center text-sm text-kelele-gray-mid">
            No accounts match.
          </div>
        ) : (
          shown.map((p, i) => (
            <div key={p.uid} className={i > 0 ? "border-t border-kelele-gray-border" : ""}>
              <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="flex-1 min-w-[200px]">
                  <div className="text-sm font-semibold text-kelele-dark">
                    {p.name || "(no name)"}
                    {p.uid === currentUid && (
                      <span className="ml-2 text-xs font-normal text-kelele-gray-mid">you</span>
                    )}
                  </div>
                  <div className="text-xs text-kelele-gray-mid">{p.email}</div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {p.isAdmin && (
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-kelele-pink-glow text-kelele-pink-dark">
                      Admin
                    </span>
                  )}
                  {p.reviewCategories.map((c) => (
                    <span
                      key={c}
                      className="px-2.5 py-1 rounded-full text-xs font-semibold bg-kelele-green-glow text-kelele-green"
                    >
                      {c}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUid(editingUid === p.uid ? null : p.uid)}
                  aria-expanded={editingUid === p.uid}
                  className="text-sm font-semibold text-kelele-pink hover:underline"
                >
                  {editingUid === p.uid ? "Close" : "Edit"}
                </button>
              </div>
              {editingUid === p.uid && (
                <PowersForm
                  person={p}
                  isSelf={p.uid === currentUid}
                  onSaved={(change) => saved(p.uid, change)}
                />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function PowersForm({
  person,
  isSelf,
  onSaved,
}: {
  person: Person;
  isSelf: boolean;
  onSaved: (change: { isAdmin: boolean; reviewCategories: string[] }) => void;
}) {
  const [isAdmin, setIsAdmin] = useState(person.isAdmin);
  // A category can be renamed or dropped after it was given. The server
  // refuses a name it does not know, so only current ones go into the form.
  const { kept, dropped } = splitKnown(person.reviewCategories, skillsList);
  const [categories, setCategories] = useState<string[]>(kept);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const oldForm = person.role === "admin";

  function toggle(c: string) {
    setCategories((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const change = await callPeopleApi(`/api/people/${person.uid}/powers`, "PUT", {
        isAdmin,
        reviewCategories: categories,
        // What this form showed when it opened. The server refuses the save
        // if another admin has changed the account since.
        expected: { isAdmin: person.isAdmin, reviewCategories: person.reviewCategories },
      });
      toast.success(`Saved powers for ${person.name || person.email}.`);
      onSaved(change);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the change.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="px-5 pb-5">
      <fieldset disabled={saving || oldForm} className="rounded-lg bg-kelele-gray-light p-4">
        <legend className="sr-only">Powers for {person.name || person.email}</legend>
        {oldForm && (
          <p className="mb-3 text-sm text-kelele-red">
            This account uses the old admin record. Run the permission migration first.
          </p>
        )}
        <label className="flex items-center gap-2 text-sm font-semibold text-kelele-dark">
          <input
            type="checkbox"
            checked={isAdmin}
            disabled={isSelf}
            onChange={(e) => setIsAdmin(e.target.checked)}
          />
          Admin
        </label>
        {isSelf && (
          <p className="mt-1 text-xs text-kelele-gray-mid">
            You cannot remove your own admin power. Ask another admin.
          </p>
        )}
        <p className="mt-4 text-sm font-semibold text-kelele-dark">Reviews these categories</p>
        {isAdmin && (
          <p className="mt-1 text-xs text-kelele-gray-mid">
            An admin can open every category. The ticks are kept in case the admin power is removed later.
          </p>
        )}
        {dropped.length > 0 && (
          <p className="mt-1 text-xs text-kelele-red">
            {dropped.join(", ")} {dropped.length === 1 ? "is" : "are"} no longer
            a category. Saving removes {dropped.length === 1 ? "it" : "them"}.
          </p>
        )}
        <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3">
          {skillsList.map((c) => (
            <label key={c} className="flex items-center gap-2 text-sm text-kelele-dark">
              <input type="checkbox" checked={categories.includes(c)} onChange={() => toggle(c)} />
              {c}
            </label>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-kelele-red">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="mt-4 px-4 py-2.5 rounded-[10px] bg-kelele-pink text-white font-semibold text-sm hover:bg-kelele-pink-dark disabled:opacity-60 flex items-center gap-2"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          Save
        </button>
      </fieldset>
    </form>
  );
}
