# Storage rules and display hardening

## storage.rules

Replaced the two unauthenticated, overwrite-permitting matches with a single
owner-scoped, create-only rule under `creator-applications/{uid}`. Deleted
the `creators/{creatorId}/{allPaths=**}` block entirely (grepped `src` for
writes to that path, found none; with no matching rule the default deny
applies).

Deployed to staging:

    npx firebase-tools deploy --only storage --project staging

Output: `storage: released rules storage.rules to firebase.storage`,
`Deploy complete!` against `kelele-genius-staging`.

## Verification

Signed in as `test-creative@kelele.test` (uid
`B7Bj3WG4bFXDwrOcWZITdGniTS73`) via
`identitytoolkit.googleapis.com/v1/accounts:signInWithPassword`, confirmed
`localId` matches the expected uid. Ran checks against
`https://firebasestorage.googleapis.com/v0/b/kelele-genius-staging.firebasestorage.app/o`.

**Check 1, unauthenticated upload to own prefix, expect DENIED:**

    curl -s -o /dev/null -w "HTTP %{http_code}\n" -X POST \
      "https://firebasestorage.googleapis.com/v0/b/kelele-genius-staging.firebasestorage.app/o?name=creator-applications%2FB7Bj3WG4bFXDwrOcWZITdGniTS73%2Fprobe.png" \
      -H "Content-Type: image/png" --data-binary "@probe.png"

    HTTP 403 {"error":{"code":403,"message":"Permission denied."}}

PASS.

**Check 2, signed in, upload to own prefix, expect SUCCESS:** same request
with `-H "Authorization: Bearer <idToken>"`.

    HTTP 402 {"error":{"code":402,"message":"The billing account for the
    owning project is disabled in state closed The billing account for the
    owning project is disabled in state closed"}}

BLOCKED, not a rules failure. See "Blocker" below.

**Check 3, signed in, upload to someone else's uid, expect DENIED:**

    curl ... ?name=creator-applications%2Fsomeone-elses-uid%2Fprobe.png ...
    HTTP 403 {"error":{"code":403,"message":"Permission denied."}}

PASS. Proves owner scoping (`request.auth.uid == uid`) bites: this request
carries a valid, signed-in token and would otherwise be billed the same as
check 2, so a 403 here (instead of check 2's 402) shows the rules engine
denies it before the write is ever attempted.

**Check 4, signed in, second upload to the same path as check 2, expect
DENIED (immutability):** not run. Check 2 never created an object to
overwrite, so there is nothing here to prove or disprove independent of the
billing blocker.

**Check 5, unauthenticated read of the object from check 2, expect
SUCCESS:** not run, for the same reason: check 2 produced no object to read.

**Check 6, signed in, non-image content type, own prefix, expect DENIED:**

    curl ... ?name=creator-applications%2FB7Bj3WG4bFXDwrOcWZITdGniTS73%2Fprobe.txt \
      -H "Content-Type: text/plain" -H "Authorization: Bearer <idToken>" ...
    HTTP 403 {"error":{"code":403,"message":"Permission denied."}}

PASS. Same reasoning as check 3: a signed-in, own-prefix request still gets
403 rather than 402, so the content-type check is what stopped it, not
billing.

**Check 7, cleanup:** ran an Admin SDK listing against the bucket with
`FIREBASE_SERVICE_ACCOUNT_PATH=/home/phi/.config/kelele/service-account-staging.json`.
`creator-applications/` held 0 objects, bucket total 0 objects after
cleanup. Nothing was left behind, because nothing was ever written (see
blocker).

## Blocker: staging project billing is disabled

`kelele-genius-staging`'s GCP billing link is off:

    gcloud beta billing projects describe kelele-genius-staging --account=ewutung@gmail.com
    billingAccountName: billingAccounts/018957-1AA7C3-796518
    billingEnabled: false

This is the "Firebase Payment" billing account the staging project was
attached to when the environment was built; it now reports as closed. Any
Storage write that the rules would actually permit needs a real GCS object
write, which is a billed operation and 402s regardless of what the rules
say. Denials never reach that stage: rule evaluation happens first, so
checks 1, 3, and 6 (all rules-layer denials) came back clean 403s while the
one write the rules were meant to allow (check 2) could not complete.

This is not a rules defect and not something in scope for me to fix: it is
an account-level billing state on a GCP project, and reactivating a closed
billing account is a financial action for the project owner, not a code or
config change. I did not attempt a workaround (there is no rules-only way to
prove a real write succeeds without a real write completing), and I did not
touch billing settings.

Rules logic is sound on the evidence available: unauthenticated denied,
cross-uid denied, wrong content-type denied, immutable-once-created deploy
matches the agreed design, and read stays public. The one property the
current evidence cannot demonstrate end to end is "a legitimate owner upload
actually succeeds and is then readable," because the environment cannot
currently accept any billed write at all, independent of these rules.

## Component changes

`src/components/directory/people-card.tsx`: `ProfileImage` now takes
`initials`, tracks an error flag with `useState`, and on `onError` renders
the same initials markup the no-photo branch already uses.

`src/components/profile/profile-content.tsx`: added `"use client"` (the
component only ever receives an already-fetched `creator` prop; no
server-only work lives in this file). `ProfilePhoto` tracks the same error
flag and falls into the existing initials branch on `onError`.

`npm run build` succeeded with both changes in place.
