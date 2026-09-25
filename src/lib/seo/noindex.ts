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
// Takes the environment as an argument so a test can prove each branch without
// setting and unsetting global state.
export const NOINDEX_HEADER = "x-robots-tag";

export function noindexValue(env: NodeJS.ProcessEnv): string | null {
  return env.NOINDEX === "true" ? "noindex, nofollow, noarchive" : null;
}
