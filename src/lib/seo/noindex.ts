// Staging must not appear in search results. On Contabo that was one line in
// the nginx vhost, and Azure container apps have no nginx in front, so the
// header has to come from the app or it silently disappears at the move.
//
// Runtime rather than build time on purpose. A build-time flag baked into an
// image is a flag that can be carried into production by a wrong deploy, and
// the result there is the opposite mistake: a public directory nobody can
// find. Reading it at runtime means turning it off is a setting, not a
// rebuild.
//
// The environment is taken as an argument rather than read from process.env, so
// a test can prove each branch without setting and unsetting global state. It is
// typed as a plain string map rather than NodeJS.ProcessEnv because that type
// requires NODE_ENV, which would make every test call site a type error that
// `next build` does not check and only `tsc --noEmit` catches.
export const NOINDEX_HEADER = "x-robots-tag";

export function noindexValue(env: Record<string, string | undefined>): string | null {
  return env.NOINDEX === "true" ? "noindex, nofollow, noarchive" : null;
}
