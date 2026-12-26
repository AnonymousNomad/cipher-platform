# ModelScope integration - design (owner: "the last thing we could do at the end")

**Owner, 2026-12-23 19:08:** "add a ModelScope connection ... so you can search for compatible
models with recommendations and install. When you download this project from the GitHub repo we
don't package anything with it but one model ... a complete integration with ModelScope. Be the
last thing we could do at the end, but I want to get everything finished and release-ready first."

**Order.** This is implemented LAST, after every other plan item and the WS-8 record pass. The
research is done (`research/MODELSCOPE_API_20261223.md`); this file is the design that research
feeds. Nothing here is built yet.

## 1. What the API gives us (verified anonymously, 2026-12-24 UTC)

| Need | Call | Notes that change the code |
|---|---|---|
| Search | `GET https://modelscope.cn/openapi/v1/models?search=&filter.library=gguf&filter.task=text-generation&filter.license=&sort=downloads&page_number=1&page_size=20` | `page_size` max 50. Filters compose. `filter.license` matches the stored string, not a normalised enum - pass the record's own value. |
| Detail | `GET /openapi/v1/models/{owner}/{repo_name}` | adds `readme`, `visibility`, `owner`, `repo_name` |
| Options | `GET /openapi/v1/models/options` | the task and licence vocabularies |
| File tree | `GET /api/v1/models/{owner}/{repo}/repo/files?Revision=master&Recursive=true&Root=` | `Data.Files[]` with `Path`, `Size`, `Sha256`, `IsLFS`, `Type`. **A listing silently truncates at 3,000 entries** - re-enumerate directories to detect it. |
| Download | `GET /api/v1/models/{owner}/{repo}/repo?Revision={rev}&FilePath={urlencoded}` | anonymous, `Accept-Ranges: bytes`. **A valid Range answers HTTP 200 with `Content-Range`, not 206**, and a range past EOF answers 200 with 0 bytes. Resume must read `Content-Range`, never the status code. |
| Hash cross-check | `HEAD /models/{owner}/{repo}/resolve/{revision}/{path}` | `X-Linked-Etag` equals the listed SHA-256 |

No SDK: `node:https`, exactly as the cloud transport does. No credential, no account.

## 2. The compatibility rule (what "compatible with this host" means)

A model is installable only when ALL of these hold:

1. The repository is GGUF (`library:gguf`) and public (not `private`, not `gated`).
2. Every file the install would fetch has a `Sha256` in the tree. A file without a hash is refused.
3. The chosen quant's total size fits the measured resident ceiling (about 15 GiB) - and the
   download itself must land on E: or L:, never C:.
4. A split model must be COMPLETE: every shard `<n>-of-<N>` present, and the shard count must match
   the header's `split.count`. This is the Qwen4 lesson - a weights half without its partner is not
   a model and must never be offered.
5. The architecture is one the engine admits (`gemma4, lfm3, lfm2, qwen2, qwen35, qwen4exp,
   deepseek2, inkling2_loop`). The ModelScope tags (`model_type:`) are a HINT only; the
   authoritative read is `general.architecture` in the GGUF header, taken locally after download and
   before registration.

A model that fails any of these is listed with the reason, never silently dropped.

## 3. The recommendation

Each search result carries a one-line verdict, most decisive first: FITS / TOO LARGE (with the
size against the ceiling) / ARCHITECTURE NOT ADMITTED / INCOMPLETE SPLIT / NO PUBLISHER HASH /
GATED. Among the fitting ones, rank by: task match (text-generation for chat and coding,
image-text-to-text for vision), then licence, then downloads, then likes. Mark one RECOMMENDED
with its reason. A model already on disk says so instead of offering a download.

## 4. The install path

1. The operator picks a model, a quant and a drive. Nothing downloads without that action.
2. Download to `<drive>\models\<owner>-<repo>-<quant>\` with Range resume (read `Content-Range`;
   treat 200-with-range as partial).
3. Verify each file's SHA-256 against the tree, and cross-check `X-Linked-Etag` on the resolve
   path. A mismatch deletes the partial file and refuses by name - the file is never registered.
4. Read the GGUF header for `general.architecture` and the split metadata; refuse a mismatch with
   the admitted list.
5. Register it in the roster as **UNCERTIFIED**. It cannot serve until the WS-3 certification
   procedure (4/4 battery + pinned digest) has run. The installer never serves anything.

## 5. Surfaces

- Face: a GET A MODEL panel in the LOCAL tab's model area (the CLOUD tab stays endpoint
  configuration only, per D219).
- Terminal: `/modelscope <query>`, `/modelscope show <owner>/<repo>`, `/modelscope install
  <owner>/<repo> <quant> <drive>`.
- Daemon routes: `GET /api/modelscope/search`, `GET /api/modelscope/model`, `POST
  /api/modelscope/install` - all operator-authenticated, all behind the same CSRF and session
  rules as the rest of the surface.

## 6. Tests

No test touches the network. The client takes a transport seam (as the cloud transport does) and
the tests drive a fake one: search parsing, the compatibility rule as a pure function, the
truncation detector, the resume logic against a 200-with-Content-Range response, the hash
mismatch refusal, the incomplete-split refusal, and "an installed model is registered uncertified
and cannot serve".

## 7. Do NOT

Do not download without the operator's explicit action. Do not download to C:. Do not serve an
installed model before it is certified. Do not treat a ModelScope tag as the architecture. Do not
accept a split set that is not complete. Do not add an SDK dependency - the suite is
zero-dependency by design.

## 8. Open questions for the owner

1. Does the release ship the resident Gemma 4 E4B Heretic as the one packaged model (my
   recommendation), or a different one?
2. Should the installer be allowed to write to L: as well as E:? (L: has 11.6 GB free.)
3. Is a licence filter a hard rule (e.g. refuse non-commercial licences) or only a label?
