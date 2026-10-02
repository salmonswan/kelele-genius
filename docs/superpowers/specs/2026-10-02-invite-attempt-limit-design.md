# Invite attempt limit: design

Date: 2026-10-02
Status: draft, waiting for review

## Why

Two routes let a person try an invite code: `/api/invites/check` and
`/api/invites/redeem`. The invites spec asks for five tries a minute per
address, shared by both routes.

On Azure that limit lives in Front Door. Tested on 2026-09-30, it does not
hold at five:

- Eight requests on separate connections all passed.
- On one connection, request six was blocked, then every second request
  passed.

Microsoft documents this. Each Front Door server keeps its own count, so a
low limit leaks. Front Door is still worth keeping, because it stops a flood
before it reaches the app. It cannot give an exact count.

The same test work found a second problem. The app decides whether a request
came through Front Door by reading the `X-Azure-FDID` header. That ID is not
a secret. Anyone who calls the container app's own address can send the same
header and walk around Front Door. This was read in the code and not tried
live.

## What this builds

1. A count kept by the app, in Firestore, that every copy of the app shares.
   It allows exactly five tries in any 60 seconds per address.
2. A real proof that a request came through Front Door, so the address the
   count is keyed on can be trusted.

Front Door and its own limit stay as they are.

## Not in scope

- Changing the Front Door firewall rule. Its match is a little wider than the
  two routes, and nothing else lives under those paths.
- Closing the container app's public address. The CMS plan relies on it.
- Any limit on other routes.

## Where a request comes from

One new setting, `INVITE_SOURCE`, says how the app learns the caller's
address. It has no default that means "open".

| Value | Used on | Proof required | Address read from |
|---|---|---|---|
| `front-door` | production | the origin secret header | `X-Azure-SocketIP` |
| `ingress` | staging | none | last value of `X-Forwarded-For` |
| unset | local development only | none | the fixed key `local` |

With `NODE_ENV=production` and the setting unset or unknown, both routes
answer 503 and log the reason. This replaces today's rule that an unset
`FRONT_DOOR_ID` lets everything through.

### The origin secret (production)

- Front Door gets a rule that sets the header `X-Origin-Secret` on every
  request it forwards. The rule overwrites, so a caller's own copy of the
  header is replaced.
- The app holds the same value in `FRONT_DOOR_ORIGIN_SECRET`. It compares the
  two in constant time.
- A second setting, `FRONT_DOOR_ORIGIN_SECRET_PREVIOUS`, is optional. The app
  accepts either value. This lets the secret be changed later without
  breaking invites while Front Door catches up.
- A request without a matching header gets the same 404 the guard gives
  today.
- `FRONT_DOOR_ID` and the `X-Azure-FDID` check are removed. The secret
  replaces them.

The value lives in the key vault `kv-genius-prod-fikia` as
`front-door-origin-secret`. The container app reads it as a secret reference,
the way it reads its other secrets. The Front Door template takes it as a
secure parameter from the vault, so it is never on a command line.

One limit to know: Front Door stores the header value as plain text in its
rule. Anyone who can read the Front Door profile in Azure can read it.

Creating this secret is a credential change. It happens only when the owner
says so, at that step of the work.

### Staging

Staging has no Front Door. The container app's own entry point sees the real
caller and appends that address to `X-Forwarded-For`. Microsoft guarantees
only the last value, so only the last value is used.

This changes the Azure migration spec, which says staging has no limit.
Staging gets the app's count and still no Front Door.

### One address, one key

- IPv4 is used as it is.
- IPv6 is cut to its first 64 bits, because one home or phone holds a whole
  block of that size.
- An IPv4 address written in IPv6 form is turned back into IPv4.
- The key is the SHA-256 of that text. This keeps raw addresses out of the
  database. It is not strong privacy, because the list of all IPv4 addresses
  is small enough to try.

If no address can be read, the request is refused with 503. It is never let
through.

## The count

Collection `inviteAttempts`, one document per key:

- `hits`: up to five times, in milliseconds, of tries that were let in.
- `expiresAt`: ten minutes after the last try, for cleanup only.

One Firestore transaction does the whole decision:

1. Read the document.
2. Drop times older than 60 seconds.
3. If five remain, refuse. The wait is the oldest time plus 60 seconds.
4. Otherwise add the current time and write.

The rule itself is a pure function, `decideAttempt(hits, now)`, so it can be
tested without a database. A refused try writes nothing.

Each address has its own document. Heavy traffic from one address cannot slow
or block another.

### Where it sits in each route

`check`: source proof, then read the body, then the count, then the invite.

`redeem`: source proof, then sign-in, then read the body, then the count,
then the invite.

A request with no sign-in or a broken body is turned away before the count.
It costs no database work and uses none of the allowance. Front Door's own
limit still sees it.

The grant check (`GET /api/invites/grant`) is not counted.

### Answers

- Over the limit: 429, `{ "reason": "rate-limited" }`, and a `Retry-After`
  header in seconds. Both screens already show the "too many tries" line for
  a 429.
- The count could not be read or written: 503 with "We could not check your
  code just now. Please try again." The error is logged. A failure never lets
  a try through.
- Each decision logs one line: the first 12 characters of the key, admitted
  or refused, and how many tries are in the window. Never the address, never
  the code.

### One screen fix

On the join screen, a 429 on redeem happens after the account was created.
The message there does not say so. It changes to: "Your account was created,
but there were too many tries. Wait a minute, then enter your code below."

## Cleanup

`firestore.indexes.json` gets a time-to-live rule on `expiresAt`, so old
count documents delete themselves. This is tidying only. The limit works
without it. It needs an indexes deploy on each project.

No change to `firestore.rules`. A collection with no rule is closed to
browsers, and the server writes through the Admin SDK.

## Deploy changes

- `web.bicep`: add `INVITE_SOURCE`, the secret reference and the optional
  previous value. Remove `FRONT_DOOR_ID`.
- `deploy-web.sh`: set `INVITE_SOURCE` from the environment name. Remove the
  ID lookup that hides its own failure.
- `frontdoor.bicep`: add the rule that sets the header, and attach it to the
  route.
- `deploy-frontdoor.sh`: stop setting `FRONT_DOOR_ID`. At the end, call
  `check` through Front Door with an empty body until it answers 400 and not
  404, or give up after a few minutes and say so. An empty body is turned
  away before the count, so this writes nothing.

Order on production, which has no public traffic yet: secret into the vault,
Front Door, app, then the checks below.

## Known limits

- A refused try still costs one database read. The count makes the limit
  exact. It does not make abuse free. Front Door stays as the shield against
  volume.
- People behind one shared address share one allowance. That is already true
  of the Front Door rule.
- Two mistakes then success is four calls out of five. Three mistakes then
  success is five. A fourth mistake has to wait up to a minute.
- If Firestore is down, invites answer 503. They could not work then anyway,
  because the invites live in Firestore.

## Tests

Unit, no database:

- `decideAttempt`: lets in five, refuses the sixth, gives the right wait,
  lets in again once the oldest try is 60 seconds old.
- Address key: IPv4, IPv6 cut to 64 bits, IPv4 in IPv6 form, rubbish refused.
- Source proof: right secret, wrong secret, missing header, previous secret,
  unset setting under `NODE_ENV=production`.

Firestore emulator, under a `demo-` project ID so it can never reach a real
project:

- 20 tries at once on one key: never more than five let in.
- Two keys do not share an allowance.
- A try after the window is let in.

Staging, live:

- Abuse: 20 fast wrong codes. Exactly five answer 400, the rest 429.
- A forged `X-Forwarded-For` does not buy a fresh allowance.
- After a minute, a try is let in again.
- Normal use: in a real browser, mistype twice, then enter a good code and
  finish. No 429. Count the calls from the app's own log lines.

Production, through Front Door, wrong codes only:

- Straight to the container app with the old ID header: 404.
- Straight to the container app with a made-up secret: 404.
- Through Front Door with a made-up secret header: still works, because
  Front Door overwrites it.
- Through Front Door with a forged `X-Azure-SocketIP`: no fresh allowance.
- Eight wrong codes on separate connections: exactly five pass.
- Afterwards, delete the count document the test made.

If the forged `X-Azure-SocketIP` test fails, the design stops there and the
address source is chosen again before anything ships.
