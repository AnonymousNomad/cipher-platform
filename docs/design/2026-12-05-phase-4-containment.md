# Phase 4 - containment: one path policy

Date: 2026-12-05. Branch feature/plum-circuit-r5-hands. No commit made.

## What was measured before anything was written

Six surfaces each decided path containment for themselves:

| surface | what it actually did |
|---|---|
| src/capabilities/vision.mjs inspect_image | no containment at all; fs.existsSync + path.resolve, so any image on the machine was readable |
| src/workstation/caps/documents.mjs | its own allowedRoots() and its own isInside(); create() used a startsWith prefix test |
| src/capabilities/adb.mjs | screenshot/pull/push took any absolute local path; the default capture went to the system TEMP |
| src/workstation/caps/godot.mjs | any project root for run/exportBuild/listPresets; only the export OUTPUT was contained |
| src/plugins/manager.mjs | a second allowedRoots() and a second prefix test, with no symlink or junction check |
| src/server.mjs serveStatic | a bare startsWith(UI) prefix test |

Three separate policies plus one surface with none. The broker holds a fourth
(projectRootState / registeredProjectRootState); it is left alone deliberately -
it answers a different question (which project may a delegation claim) and its
refusal vocabulary is already typed.

## The design

src/containment.mjs owns WHICH roots are authorised. It does not re-implement
the check: the check is the existing resolveInside() in src/workstation/v0/fs.mjs,
which already enforces the HTTP-credential guard and the real-path comparison
that catches a symlink or junction escape. One mechanism, one vocabulary.

Scopes (a scope names a fixed root set; roots are never taken from a request):

- HOME                  Cipher home
- CIPHER                Cipher home + mission root
- PROJECTS              the operator's registry (state/projects.json)
- DOCUMENTS             Documents/Desktop/Downloads + home documents/research/inbox + CIPHER_DOC_ROOTS
- CIPHER_AND_PROJECTS   godot project roots, plugin workspaces
- WORKSTATION           vision inspect, adb local paths
- DOCUMENTS_WRITE       home documents only - documents.create stays narrow
- STATIC_UI             the served UI directory

Refusal codes are the existing ones, plus PATH_EXCLUDED_BY_OPERATOR, which is
the code assignment.mjs already uses for the operator's absolute exclusion.
A caller-supplied root list, base or root is ignored by design; a contract
proves it.

The operator exclusion is decided on the RESOLVED STRING before any filesystem
call, so an excluded path is never stat-ed, listed or read - and an exclusion
named in the registry never becomes a root.

## Behaviour changes the operator will see

- documents.read outside the document areas now answers PATH_ESCAPE instead of
  OUTSIDE_ALLOWED_ROOTS.
- documents.create refuses a subdir that escapes, with a typed code. The old
  prefix test accepted a sibling directory whose name merely extended the
  documents directory - it wrote there. That is now refused.
- adb screenshot/pull/push are contained, and the default capture lands in
  Cipher's own scratchpad instead of the system temp directory.
- godot run/exportBuild/listPresets refuse an unauthorised project root BEFORE
  the existence check. listPresets now THROWS instead of returning an empty
  list, so an unauthorised project cannot look like a project with no presets.
- godot export output is contained by the shared policy; the refusal code is
  PATH_ESCAPE rather than OUTPUT_OUTSIDE_PROJECT.
- plugin workspaces are contained by the shared policy, so a junction inside a
  root can no longer widen a plugin's reach.
- serveStatic is contained by the shared policy.

## The static-serve control, measured

serveStatic is live (http-server.mjs passes the URL path to it). Its bare
prefix test IS weaker than the shared policy: a sibling directory whose name
extends the UI directory would have passed it. It is not reachable, because
new URL() strips dot segments and converts backslashes before the call, and
percent-encoded separators stay encoded. So it was a real control in practice,
not a hole - and it is now the same policy as everything else.

## Evidence

- tests/containment-policy.test.mjs: 31 laws. Watched RED first (31 tests, 6
  pass, 25 fail, runner exit 1); the failures named the defects - an untyped
  refusal, a create that wrote a sibling directory, listPresets that read an
  outside presets file, a plugin workspace accepted through a junction.
- GREEN: 31 of 31, runner exit 0.
- Neighbours (workstation, fs, http, boundary, preservation): 95 of 95.

## Not covered, stated plainly

- The two listPresets CALL SITES (src/server.mjs and src/workstation/index.mjs)
  were changed to surface the typed refusal instead of a 500. That change is
  IMPLEMENTED and was read back, but no contract drives those two call sites.
- No end-to-end HTTP proof of the static-serve sibling case was run, because
  the URL parser makes it unreachable; the policy-level law covers the policy.
- The broker's project-root policy is unchanged.
