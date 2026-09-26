// The two invite routes need no sign-in and each one costs a Firestore read,
// so the rate limit in front of them is what stops a stranger spending the
// project's budget. On Azure that limit lives in Front Door, and the container
// app keeps its own public address, which would walk straight around it.
//
// Front Door stamps X-Azure-FDID on everything it forwards, and that header
// cannot be forged past Front Door because Front Door overwrites it. Knowing
// the profile id is therefore enough to tell the two apart.
//
// With FRONT_DOOR_ID unset this returns true for everything. Staging has no
// Front Door, local development has none, and production has none until the
// switch, so the guard has to be invisible in all three.
export function cameThroughFrontDoor(
  req: Request,
  env: Record<string, string | undefined>,
): boolean {
  const expected = (env.FRONT_DOOR_ID ?? "").trim().toLowerCase();
  if (expected.length === 0) return true;
  const seen = (req.headers.get("x-azure-fdid") ?? "").trim().toLowerCase();
  return seen === expected;
}
