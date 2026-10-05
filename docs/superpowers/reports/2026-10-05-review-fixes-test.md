# Three fixes to the review flow, and what they were tested against

Written 2026-10-05. The owner reported three things after using the review
screens.

## What was wrong, and what changed

1. **No way to see a full profile before it is public.** The review panel
   linked to `/profile/{id}`, which answers "not found" until a profile is
   verified and published. A reviewer following the link, and an applicant
   looking for their own pending profile, both got nothing. There is now a
   "View full profile" button that opens the real profile layout in a
   window over the page. It is on the review panel, on the applicant's
   dashboard, and on the last step of the application form, where it is
   built from what has been typed so far.
2. **The admin was made to review.** Verify was switched on by the admin's
   own score sheet, so an admin had to tick six boxes whatever the
   reviewers said. The reviewers' sheets did load, but as a short summary
   under the admin's own blank sheet. Now the reviewers' sheets come first
   and can be opened in full, the admin's own sheet is optional and folded
   away, and Verify needs one sheet marked ready with nothing blocking.
3. **Initials on the review board.** The row never looked at the profile
   picture. It shows the picture now, and falls back to initials when
   there is none or it fails to load.

## Tested

First on a local build pointed at staging data, then on the staging website
itself, in a real browser both times. Production was checked from outside
only, as described at the end.

- **Unit tests.** 420 pass. New: 8 for what switches Verify on, 8 for
  turning the form into a profile record.
- **Submit still saves the same record.** Submit was changed to share its
  code with the preview. The two walks that submit a real application,
  `uploads-check.mjs` (46 checks) and `upload-early-check.mjs` (14), both
  pass, including their checks of what is stored.
- **The preview, in all three places.** A reviewer opens the full profile
  of a pending application, sees the line saying it is not public, finds
  no Edit button, and closes it. A pending applicant opens their own from
  the dashboard. On the form, the preview opens before anything is sent,
  holds the profile picture and three hero pictures from storage, all
  loaded, and closing it returns to the form.
- **The admin decides.** With one reviewer's sheet marked ready and clear,
  the admin's own sheet is folded away, Verify is on, the reviewer's full
  sheet opens read-only, and the admin verifies in the browser. No sheet
  is written under the admin's name. With no review at all, the panel says
  so, Verify is off and says why, and Not Yet is still on.
- **The admin who scores alone.** `review-check.mjs`, 28 checks: Verify is
  off with no review, ticking the boxes alone does not turn it on, marking
  the sheet ready does, and the verify lands.
- **The picture on the row.** The row holds the applicant's picture, from
  the right address, and it loaded.
- **Nothing else broke.** `people-check.mjs` (25), `permissions-check.mjs`
  (16) and `reviewer-check.mjs` (40) pass.

Every walk deleted what it made.

## Not tested

- The new screens on production, signed in. Nobody has opened them there
  yet.
- A ready sheet that blocks: a reviewer marks ready with a box unticked,
  and the admin sees Verify off with that reviewer named. It has unit
  tests only.
- Two or more reviewers on one application, in a browser.
- The picture falling back to initials when its address is broken. The
  code handles it. No test broke an address on purpose.
- A phone, a keyboard-only pass, and accessibility tools. The preview
  window closes on Escape, but focus is not moved into it or held there.

## On staging and production

Staging runs `genius-web:f8c7ef4`. The six walks passed there, 209 checks,
after two of my own checks were corrected:

- The picture check on the review row looked before the picture had
  finished loading. A deployed site answers slower than a local one. The
  check waits now.
- The form preview check insisted every picture came from storage. Some
  were still uploading, and the preview showed those straight from the
  browser, as designed. Read from the window itself: 11 pictures, all
  loaded, 5 from storage and 5 from the browser. That covers a picture
  still on its way.

Production runs the same image, deployed by the pipeline, which passed
every step. Checked there under the real name, with no sign-in: the pages
answer 200, the health check names the production project and CMS, the
admin and dashboard screens redirect to sign-in, the People route answers
401, the invite guard still holds, and a made-up profile address answers
404. The site address and the invite settings are unchanged.

## Defects found on the way

- One of the walks waited for the word "Marked" to know a decision had
  landed. The panel now also says "marked ready", so the wait ended early
  and the walk read the database too soon. The walk was wrong, not the
  app. It waits for the decision's own line now.

## A limit to know

The Verify gate lives in the screen. The database rules still let an admin
change a status directly. So it stops a mistake, not a determined admin.
