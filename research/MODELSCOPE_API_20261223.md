# ModelScope public API research for the Cipher Platform model browser and installer

Date: 2026-12-23 (America/Chicago; live HTTP responses were dated 2026-12-24 UTC)
Scope: research only. No product code, no weight downloads, no installs, no authentication, no accounts.
Host facts taken as given: i7-8750H, 16 GB RAM, GTX 1060 6 GB, about 15 GiB measured resident ceiling;
Covert Engine r8 (llama.cpp b12969) admits only `gemma4, lfm3, lfm2, qwen2, qwen35, qwen4exp, deepseek2, inkling2_loop`;
an installed model must be hash-verified when a publisher hash exists and certified before serving;
downloads must never land on C:; use E: or L:.

Everything below was checked against at least one source that was actually opened. Requests during this
research were read-only GET/HEAD calls with no credentials. No GGUF weight body was downloaded.

## 1. Sources opened

| Source | What it establishes |
|---|---|
| `https://modelscope.cn/.well-known/openapi.json` (OpenAPI 3.1.1, info.version `1.1.0+master.20261126T093731Z`) | Official OpenAPI document: `/openapi/v1/models`, `/openapi/v1/models/{owner}/{repo_name}`, `/openapi/v1/models/options`, search parameters, sort enum, response schemas and examples. |
| Live responses from `https://modelscope.cn/openapi/v1/...` and `https://modelscope.cn/api/v1/...` on 2026-12-24 UTC | Actual field names, anonymous status codes, sizes, SHA-256 values, headers, Range behavior. Exact URLs are in the worked examples. |
| `https://raw.githubusercontent.com/modelscope/modelscope/master/modelscope/hub/file_download.py` | Official SDK: `get_file_download_url()` builds `{endpoint}/api/v1/models/{model_id}/repo?Revision={revision}&FilePath={file_path}`; Range resume uses `Range: bytes=partial-(file_size-1)`. |
| `https://raw.githubusercontent.com/modelscope/modelscope_hub/main/src/modelscope_hub/_legacy_api.py` | Official client source: `repo/files` endpoint, no pagination for model file listings, recursive directory re-enumeration to work around silent truncation, `/repo?FilePath=...` download URL pattern. |
| `https://raw.githubusercontent.com/modelscope/modelscope_hub/main/src/modelscope_hub/constants.py` | `REPO_FILES_TRUNCATION_LIMIT: int = 3000`. |
| `https://raw.githubusercontent.com/modelscope/modelscope_hub/main/src/modelscope_hub/_download.py` | Client credit: uses `X-Linked-ETag` as a SHA-256 when caller metadata is absent; validates resume responses; verifies SHA-256. |
| `https://raw.githubusercontent.com/modelscope/modelscope_hub/main/README.md` and `https://github.com/modelscope/modelscope_hub` | Official SDK/CLI (`modelscope_hub 0.7.3`), Range resume, SHA-256 integrity checks, public-read fallback without a token, 403 permission-vs-quota behavior, listing retry/truncation notes. |
| `https://pypi.org/pypi/modelscope/json` and `https://pypi.org/pypi/modelscope-hub/json` | Official Python packages exist: `modelscope 1.40.3`, `modelscope_hub 0.7.3`; `modelscope_hub` summary: "The official Python client to connect with ModelScope Hub." |
| `https://raw.githubusercontent.com/ggml-org/ggml/master/docs/gguf.md` | GGUF metadata key `general.architecture`; single-file deployment; shard naming `<ShardNum>-of-<ShardTotal>` with 5-digit zero padding starting at 00001; sidecar names `mmproj`, `mtp`; LoRA/vocab types. |
| `https://www.modelscope.cn/docs/models/download` and `https://www.modelscope.cn/docs/model-service/API-Inference/intro` | Opened; the reader returned only site chrome (pages are client-rendered). No substantive claim below relies on them. |
| `E:\cipher-platform\AGENT_NOTES.md` (read-only local reference) | Existing Cipher certification gate/roster exists (e.g. `state/model-certifications.json` referenced near line 431; certification roster near lines 751 and 791). Exact registry/certification API was not part of this research. |

## 2. Endpoint table

| # | Purpose | Method and path | Parameters | Response fields that matter | Auth required | Source |
|---|---|---|---|---|---|---|
| 1 | Search models | `GET https://modelscope.cn/openapi/v1/models` | `search` (model name/author substring, maxLength 100), `owner`, `sort=default\|downloads\|likes\|last_modified`, `page_number` (default 1, min 1), `page_size` (default 10, max 50), `filter.task`, `filter.library`, `filter.model_type`, `filter.custom_tag`, `filter.license`, `filter.deploy` | `success`, `request_id`, `data.total_count`, `data.page_number`, `data.page_size`, `data.models[]`: `id`, `display_name`, `description`, `downloads`, `likes`, `license`, `tasks[]`, `created_at`, `last_modified`, `file_size`, `params`, `tags[]`, `private`, `gated` | No for anonymous public read (real 200). OpenAPI lists `bearerAuth` globally, but the no-token call succeeds. | OpenAPI + live GET |
| 2 | Model detail | `GET https://modelscope.cn/openapi/v1/models/{owner}/{repo_name}` | path `owner`, `repo_name` | All search fields plus `owner`, `repo_name`, `readme`, `model_category`, `visibility` (`public\|private\|gated`); optional AIGC/science fields | No for public model (real 200) | OpenAPI + live GET |
| 3 | Task and licence option lists | `GET https://modelscope.cn/openapi/v1/models/options` | none | `data.tasks[]`, `data.license[]` each with `type`, `id`, `label` | No (real 200) | OpenAPI + live GET |
| 4 | Repository file tree | `GET https://modelscope.cn/api/v1/models/{owner}/{repo}/repo/files?Revision=master&Recursive=true\|false&Root=<directory>` | `Revision` (branch/tag; `master` used), `Recursive` (bool), `Root` (optional directory; omitted or empty for root) | Envelope `Code`, `Data`, `Message`, `RequestId`, `Success`; `Data.Files[]`: `Name`, `Path`, `Type` (`blob` or `tree`), `Size`, `Sha256`, `IsLFS`, `Mode`, `Revision`, `CommittedDate`, `CommitMessage`, `CommitterName`, `InCheck`; `Data.IsVisual`, `Data.LatestCommitter` | No for public repo (real 200) | Legacy API observed + SDK `_legacy_api.py` |
| 5 | Download one file | `GET https://modelscope.cn/api/v1/models/{owner}/{repo}/repo?Revision={revision}&FilePath={urlencoded path}` | `Revision`, `FilePath` (full path from file tree, URL-encoded; `quote_plus` in SDK) | Binary body; headers `Content-Length`, `Content-Type`, `Content-Disposition`, `Accept-Ranges: bytes`, `Content-Range` (on ranges). No ETag/Content-MD5/OSS hash observed. | No for public repo (real HEAD 200; anonymous Range GET on README) | Live HEAD/Range + SDK source |
| 6 | Alternate resolve URL (hash header) | `GET/HEAD https://modelscope.cn/models/{owner}/{repo}/resolve/{revision}/{path}` | path only (`master` used) | `X-Linked-Etag` equals the file's listed SHA-256; CORS allows `Range`; Range GET works; HEAD did not report Content-Length | No for public repo (real HEAD 200) | Live HEAD/Range (not in OpenAPI) |
| — | Old-style search URL | `GET https://modelscope.cn/api/v1/models?PageSize=...&PageNumber=...&Name=...` | — | Returned 404 during this research; do not use. | — | Live GET (negative result) |

Notes on search filters from the OpenAPI component schema:
- `search` searches model names and authors (organisations/individuals) as a substring, not README text.
- `filter.library=gguf` returns repositories tagged `library:gguf`. `filter.task=text-generation` and `filter.custom_tag=gguf` also work. `filter.model_type` exists but is not reliable for GGUF architecture: many GGUF repositories have no `model_type:` tag.
- Filters compose with `&` (for example `filter.library=gguf&filter.task=text-generation`).
- `filter.license` matches the stored string, not a normalised enum: observed `apache-2.0` and legacy `Apache License 2.0` behave as distinct values. Pass the exact `license` value from the model record.

## 3. Worked examples

### 3.1 Search

Request sent (anonymous GET):

```http
GET /openapi/v1/models?search=GGUF&page_size=3&sort=downloads HTTP/1.1
Host: modelscope.cn
Accept: application/json
```

Essential response (HTTP 200):

```json
{
  "success": true,
  "request_id": "omitted",
  "data": {
    "total_count": 21978,
    "page_number": 1,
    "page_size": 3,
    "models": [
      {
        "id": "ISTA-DASLab/Qwen3.8-Flash-Next-GSQ-RCO-GGUF",
        "display_name": "Qwen3.8-Flash-Next-GSQ-RCO-GGUF",
        "downloads": 13939165,
        "likes": 131,
        "license": "apache-2.0",
        "tasks": ["image-text-to-text"],
        "file_size": 294815175840,
        "params": 176943899520,
        "private": false,
        "gated": false,
        "tags": ["license:apache-2.0", "library:gguf", "library:pytorch", "task:image-text-to-text", "custom_tag:gguf", "custom_tag:quantization"]
      },
      {
        "id": "unsloth/DeepSeek-R1-GGUF",
        "license": "mit",
        "tasks": [],
        "file_size": 6126649187943,
        "params": 671026419200,
        "tags": ["license:mit", "model_type:deepseek_v3", "library:gguf"]
      }
    ]
  }
}
```

Filtered request confirming GGUF + text-generation + sorting:

```http
GET /openapi/v1/models?search=Qwen3&filter.task=text-generation&filter.library=gguf&page_size=3&sort=downloads
```

Observed `total_count=998`; first results included `unsloth/Qwen3-30B-A3B-GGUF` (tags include `library:gguf`, `task:text-generation`), `Qwen/Qwen3-8B-GGUF` (`license=apache-2.0`, `file_size=32035095530`, `params=8190735360`), and `Qwen/Qwen2.5-3B-Instruct-GGUF` (`license=other`).

Search totals observed with `page_size=1&sort=downloads`:
- `filter.library=gguf`: 23,705
- `filter.library=gguf&filter.custom_tag=gguf`: 18,059
- `filter.library=gguf&filter.task=text-generation`: 12,535
- `filter.library=gguf&filter.model_type=qwen2`: 184

Response headers on the search call included `X-Modelscope-Api-Name: ListModels`, `X-Modelscope-Api-Version: 20260413`, `X-Powered-By: ModelScope-Gateway`, `X-Ratelimit-Decision: allow`, `X-Ratelimit-Decision-Us`, `X-Ratelimit-Total-Us`, `X-Ratelimit-Wait-Us`. No numeric rate-limit allowance header was present.

### 3.2 Model detail

Request:

```http
GET /openapi/v1/models/Qwen/Qwen3-0.6B-GGUF HTTP/1.1
Host: modelscope.cn
```

Observed `key: value` subset (HTTP 200, `success=true`):

```text
id=Qwen/Qwen3-0.6B-GGUF
display_name=千问3-0.6B-GGUF
owner=Qwen
repo_name=Qwen3-0.6B-GGUF
license=apache-2.0
tasks=[text-generation]
model_category=base
visibility=public
gated=False
private=False
downloads=131690
likes=32
file_size=639466919
params=596049920
created_at=2025-05-05T08:24:22Z
last_modified=2025-05-12T11:16:51Z
readme="<markdown string>"
tags=[license:apache-2.0, library:gguf, library:pytorch, custom_tag:gguf, ...]
```

Observed detail keys: `created_at, description, display_name, downloads, file_size, gated, id, last_modified, license, likes, model_category, owner, params, private, readme, repo_name, tags, tasks, visibility`.

### 3.3 File tree

Request:

```http
GET /api/v1/models/Qwen/Qwen3-0.6B-GGUF/repo/files?Revision=master&Root=
```

Observed (HTTP 200): `Code=200`, top-level `Data.Files` has 6 blobs. Essential rows (actual values):

| Path | Size | Type | IsLFS | Sha256 |
|---|---:|---|---|---|
| `.gitattributes` | 2,133 | blob | false | `363242e25b4faa706b5f82edfcf4ca08d8fab6226f6531cd979ae63ec0ceebf5` |
| `LICENSE` | 11,544 | blob | false | `5de36594c10839788a8c589443a8ef9d8b8d17c65a1b5807206ae037fc36c6bd` |
| `Qwen3-0.6B-Q8_0.gguf` | 639,446,688 | blob | true | `9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031` |
| `README.md` | 6,236 | blob | false | `44adabae2153c3a7bb741b86fbffd48736bc95118831935fdfc4d3cc1854f2f5` |
| `configuration.json` | 48 | blob | false | `a78221ae93dd8977b26fcd1d106fa5ad7e7f1fd3a7d93bfd9d6fba5ed00ec4d2` |
| `params` | 270 | blob | false | `52610851456960402dc4ce4966dbea0eb83bb1d72c3eeeaefaafe09b4690ad9c` |

Nested-directory example (shards and sidecar risk):

```http
GET /api/v1/models/unsloth/DeepSeek-R1-GGUF/repo/files?Revision=master&Root=
GET /api/v1/models/unsloth/DeepSeek-R1-GGUF/repo/files?Revision=master&Root=DeepSeek-R1-Q4_K_M
```

- Root returned 17 entries, mostly `Type=tree` directories (`DeepSeek-R1-BF16`, `DeepSeek-R1-Q2_K`, `DeepSeek-R1-Q4_K_M`, ...).
- `Root=DeepSeek-R1-Q4_K_M` returned 18 files, including 9 shards for the base model and 9 for the Zero variant:
  - `DeepSeek-R1-Q4_K_M/DeepSeek-R1-Q4_K_M-00001-of-00009.gguf`: 48,339,779,936 bytes, `IsLFS=true`, SHA-256 `d111d9e28b4035e6781906b6451b7866737b4a4ee734baa1575c55d8aa1b4200`
  - `...-00009-of-00009.gguf`: 14,798,482,144 bytes, SHA-256 `a2cedd446437830456b9378410560f2bf7f1041cab6a929b14330c1112706d47`
- The `Path` field includes the folder prefix; use that full path as `FilePath` in the download endpoint.

### 3.4 Download and Range behavior

HEAD request (anonymous, no body):

```http
HEAD /api/v1/models/Qwen/Qwen3-0.6B-GGUF/repo?Revision=master&FilePath=Qwen3-0.6B-Q8_0.gguf HTTP/1.1
Host: modelscope.cn
```

Observed response headers (HTTP 200, direct from nginx/1.24.0; no redirect):

```http
Content-Type: application/octet-stream
Content-Length: 639446688
Accept-Ranges: bytes
Content-Range: bytes 0-639446687/639446688
```

No `ETag`, `Content-MD5`, `x-oss-hash-*`, or SHA-256 header was present on this download response.

Range test on a non-weight file (`README.md`, 6,236 bytes):

```http
GET /api/v1/models/Qwen/Qwen3-0.6B-GGUF/repo?Revision=master&FilePath=README.md HTTP/1.1
Range: bytes=6000-6235
```

Observed: **HTTP 200, not 206**; `Content-Length: 236`; `Content-Range: bytes 6000-6235/6236`; `Accept-Ranges: bytes`. The 236 returned bytes matched bytes 6000..6235 of the full file exactly. An open-ended `Range: bytes=6000-` returned 236 bytes. A past-EOF range `Range: bytes=6236-` returned HTTP 200 with 0 bytes (not 416).

Full anonymous README fetch: 6,236 bytes, SHA-256 `44adabae2153c3a7bb741b86fbffd48736bc95118831935fdfc4d3cc1854f2f5`, exactly equal to the file-tree `Sha256` and the `X-Linked-Etag` on `/resolve/master/README.md`.

Resume implication: the official SDK sends `Range: bytes={existing_size}-{file_size-1}`. Because this gateway can answer a valid range with HTTP 200 + `Content-Range`, the client must accept both 206 and 200-with-matching-`Content-Range`, verify that the returned range starts at the partial offset and that the total matches the expected size, and discard/restart anything else. A stale partial larger than the expected size must be discarded before requesting a range because past-EOF does not return 416 here.

### 3.5 Alternate resolve URL

```http
HEAD /models/Qwen/Qwen3-0.6B-GGUF/resolve/master/Qwen3-0.6B-Q8_0.gguf HTTP/1.1
Host: modelscope.cn
```

Observed (HTTP 200): `X-Linked-Etag: 9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031`, which equals the file-tree `Sha256` for the GGUF. No `Content-Length` was reported on this HEAD response. `Access-Control-Allow-Headers` includes `Range` and `Authorization`; `Access-Control-Expose-Headers` was not observed. A Range GET on `/resolve/master/README.md` (`bytes=0-99`) returned HTTP 200, 100 bytes, `Content-Range: bytes 0-99/6236`, and the same `X-Linked-Etag` value as the file-tree SHA-256.

### 3.6 Licence and task options

Request: `GET https://modelscope.cn/openapi/v1/models/options` (anonymous, HTTP 200).

Observed: 19 licence items and 188 task items. The 19 licence `id` values were:
`apache-2.0, gpl-2.0, lgpl-3.0, mit, lgpl-2.1, gpl-3.0, afl-3.0, ecl-2.0, cc-by-4.0, creativeml-openrail-m, cc-by-nc-nd, agpl-3.0, cc-by-nc-4.0, cc-by-nc-sa-4.0, odc-by-1.0, cc-by-sa-4.0, cc0-1.0, bsd-3-clause, other`.
Observed labels include `apache-2.0 -> Apache License 2.0`, `mit -> MIT License`, `other -> other`.
Caveat: older repositories can still carry a non-canonical stored value such as `Apache License 2.0` in the `license` field (seen in live search), so do not assume only these 19 strings occur.

GGUF language-model licence values observed in live search:
- `Qwen/Qwen3-8B-GGUF`, `unsloth/Qwen3-30B-A3B-GGUF`, `unsloth/Qwen4-35B-A3B-GGUF`: `apache-2.0`
- `unsloth/DeepSeek-R1-GGUF`: `mit`
- `Qwen/Qwen2.5-3B-Instruct-GGUF`, `LiquidAI/LFM2.5-Audio-1.5B-GGUF`, `unsloth/LFM2.5-24B-A2B-GGUF`, `LiquidAI/LFM3-Audio-2B-GGUF`: `other`
- `unsloth/gemma-4-*` GGUF repos: `apache-2.0` in ModelScope metadata. Do not treat that as legal clearance: Gemma upstream terms and the repository `LICENSE` must be read by the operator; ModelScope licence metadata is publisher-supplied and can be wrong or incomplete.

## 4. Proposed compatibility rule

"Compatible" means format + host fit + admitted architecture + public anonymous access. Licence is a separate gate surfaced to the operator, not silently folded into hardware compatibility.

### 4.1 Candidate discovery (filters the product should apply)

1. Search only GGUF repositories: `filter.library=gguf` (optionally `filter.task=text-generation` or `image-text-to-text`, plus `search`/keyword and `sort=downloads` or `likes`). `filter.model_type` is only a discovery hint, never proof of architecture.
2. Fetch model detail for each candidate. Refuse/omit any with `private=true`, `gated=true`, or `visibility != "public"`. Reason: anonymous access is the only access path this product has; gated/private repositories may require login/approval and were not tested anonymously.
3. List files at `Revision=master` (record the exact revision string used). If a listing is truncated at 3,000 entries or cannot be fully enumerated, mark it INCOMPLETE and refuse to build a candidate from a partial listing. For normal GGUF repos (dozens of files) one non-recursive root listing plus one per quant folder is enough; use the SDK's directory-by-directory walk for larger repos.
4. Enumerate only `Type=blob` files ending in `.gguf`, using the full `Path`. Ignore non-GGUF files (README, LICENSE, config, imatrix, params, template).

### 4.2 Candidate file set: weights vs shards vs sidecars

Do not treat the whole repository as one model. A repository usually holds many quantisations and sometimes multiple variants. Observed example: `unsloth/Qwen3-8B-GGUF` reports repo `file_size=32,035,095,530` while individual quant files range from 2,275,379,008 (`UD-IQ1_S`) to 16,388,044,384 (`BF16`) bytes. Search/detail `file_size` is the sum over the repository, not the size of the quant to install.

Classification rule:
- **Sidecar, not a standalone model**: names starting `mmproj-` or `mtp-` (GGUF naming convention), and files whose GGUF type/metadata marks LoRA or vocab. Never present these as a standalone install candidate; they may be needed only alongside a base model, which is out of scope for the first installer.
- **Split weight set**: filename matches `^(?<prefix>.+)-(?<part>\d{5})-of-(?<total>\d{5})\.gguf$`. Group by `prefix` and `total`; require exactly parts 1..N present, no duplicates, and all `Type=blob`. Observed real layout: `DeepSeek-R1-Q4_K_M/DeepSeek-R1-Q4_K_M-00001-of-00009.gguf` ... `00009-of-00009.gguf`. Install the whole set only. Refuse partial sets and mixed-variant directories (the observed folder contains both base and Zero shard sets).
- **Single-file weight**: a `.gguf` blob with no shard suffix, not a sidecar. Install that one file only.
- Total weight bytes = sum of `Size` over the selected single file or complete shard set. Use file-tree sizes, never the repo `file_size` or `params`, to decide fit.

Format note: GGUF is documented as single-file deployable and self-describing; still verify the first shard's header locally before registering because a repository's file extension alone does not prove a usable architecture or completeness. `IsLFS` is not a reliable weight classifier (it depends on how the publisher stored the file); use path/name + `.gguf` + GGUF header.

### 4.3 Size rule ("anything larger cannot be served here")

- Hard refuse if selected weight bytes > 15 GiB (the measured resident ceiling). This alone is necessary but not sufficient: resident memory also includes KV cache/context and runtime overhead.
- The recommendation must compare `weight_bytes + estimated_kv_bytes` against the 15 GiB ceiling and show the headroom. The exact KV estimator/context budget is not defined by this API research; until it exists, prefer candidates with clear headroom and refuse candidates that leave no margin. (Open unknown, listed in section 6.)
- Also design installation around disk, not host RAM: stage on E: or L:, check free space against selected bytes plus configured reserve; never C:.

### 4.4 Architecture rule (allow-list must be proven from the GGUF header)

- The product must read `general.architecture` from the first GGUF shard's metadata (GGUF spec: lowercase ASCII `[a-z0-9]+`). It is the only trustworthy architecture identifier available from public metadata.
- Accept only `gemma4`, `lfm3`, `lfm2`, `qwen2`, `qwen35`, `qwen4exp`, `deepseek2`, `inkling2_loop` (host fact).
- Refuse any file/set whose architecture is missing, unparsable, or not in that list. Do not infer compatibility from repository name, `display_name`, `tasks`, or `filter.model_type`. Example of the trap: `Qwen/Qwen3-8B-GGUF` is named Qwen3; the allow-list does not include `qwen3`, so a name-based match would be wrong in either direction. Only the header decides.
- Because the full weight file is not to be pulled for an unverified candidate, the browser can first request a bounded prefix Range read of the first shard and parse its GGUF metadata; if a bounded prefix cannot reach `general.architecture`, mark the candidate PROVISIONAL (not recommended) rather than guessing. The exact prefix size sufficient for every tokenizer is UNVERIFIED (tokenizer arrays can be large); a safe fallback is to stage the selected file on E:/L:, verify/persist, parse the header locally, and refuse before registration if the architecture fails.
- After download, re-parse `general.architecture` from the local first shard and store it in the install record; certification still must run before serving.

### 4.5 Licence gate

- Display the exact `license` field and a link to the repository README/LICENSE. Record it in the install manifest.
- Refuse to auto-recommend a candidate with missing licence or `other` until the operator explicitly acknowledges it; `other` was common among GGUF LMs (notably LFM). Do not silently present custom-licence models as equivalent to `apache-2.0`/`mit`.
- Do not rely on ModelScope metadata alone for legal clearance. Observed metadata assigns `apache-2.0` to `unsloth/gemma-4-*` GGUF repos; Gemma upstream terms may differ, so surface the repository LICENSE/README for the operator's decision.

### 4.6 Recommendation output

There is no search-only "+1" recommendation possible because architecture and true candidate size require the file tree and GGUF header. Recommended flow:
1. Search GGUF/public candidates by keyword.
2. For each candidate, list files and build concrete quant/shard candidates with total bytes.
3. Hard-filter: complete file set, public, total bytes <= 15 GiB, architecture in allow-list (or mark PROVISIONAL if header not yet read), licence acceptable.
4. Rank surviving candidates by: verified architecture (preferred), memory headroom (larger is better), completeness, downloads/likes, freshness. Show the exact quant/file name and total bytes. If nothing survives, show "no compatible model found" rather than recommending an unverified one.
5. Require an explicit operator action to install a named repository + quant/file set; browsing, searching or showing a recommendation never starts a download.

## 5. Proposed install path

The product flow: **choose drive -> resolve file set -> download to staging with resume -> verify publisher hash -> parse/validate header -> register -> certify -> only then serve**.

1. **Operator action.** The operator selects one repository and one concrete quant/file set (for split files, the whole set). Record: repo `id`, exact `Revision` requested (currently `master`; an immutable commit/tag pin is UNVERIFIED), selected relative `Path`s, expected sizes and publisher SHA-256 values.
2. **Choose target drive.** `models_root` must be on E: or L: (configurable), never C:. Resolve the final path and drive letter before writing; refuse if it resolves to C:. Verify free space >= total selected weight bytes + configured reserve on the target volume. Keep staging and final directories on the same volume so the final move can be an atomic rename.
3. **Fetch file tree at the recorded revision.** Use endpoint 4 with `Revision` and `Root`; reject incomplete/truncated listings. Capture per-file `Path`, `Size`, `Sha256` (and `IsLFS` as diagnostic only).
4. **Download to staging, one chosen file at a time (or bounded concurrency).** Use endpoint 5 with URL-encoded `FilePath` and the recorded `Revision`. No token, no cookies required for public repos. Write to a `.part` file under `<models_root>/staging/<repo-id>/...`. For resume:
   - If existing `.part` size > expected `Size`, delete it and start from zero (past-EOF does not return 416 here).
   - Send `Range: bytes={partial}-{expected_size-1}`.
   - Accept HTTP 206 or HTTP 200 with `Content-Range` starting at `partial` and total `expected_size`; append only then. If the server returns the whole file from byte 0, restart the `.part` file rather than appending.
   - Reject responses whose `Content-Length` or `Content-Range` disagree with the expected size, and reject HTML/JSON error bodies; do not treat a 200 with an error page as weight data.
5. **Verify the publisher hash before anything becomes installable.** Compute SHA-256 locally over the complete downloaded file and compare with the file-tree `Sha256`; compare actual byte length with `Size`. Also check optional `X-Linked-Etag` from endpoint 6 if used as a cross-check. If the file-tree hash is empty, check `X-Linked-Etag`; if neither exists, mark `hash_status=unverified` and do not claim publisher verification. Observed for non-weight README: file-tree `Sha256` == full-file SHA-256 == `X-Linked-Etag`. For LFS weight blobs, the field has the same shape and the official client treats `X-Linked-Etag` as SHA-256, but a full weight download was deliberately not performed here (see UNVERIFIED).
   - On mismatch: delete the suspect file (or quarantine it as rejected), do not register, and report expected vs actual prefix.
   - On success: rename `.part` to the final staged file name; for a shard set, verify every shard individually and only proceed when all pass.
6. **Validate GGUF header locally.** Parse the first shard (or single file) header, confirm magic `GGUF`, read `general.architecture`, confirm it is in the allow-list, and reject before registration if not. Capture metadata needed for later certification (at least architecture, file sizes, shard count).
7. **Register atomically.** Only after all files in the set pass size + hash verification and the architecture check, move the set into its final model directory (same volume atomic rename) and atomically write an install manifest containing at least: repo id, revision string, file relative paths, sizes, publisher SHA-256 per file, local paths, parsed architecture, licence string, source URLs, download timestamp, hash verification status, and listing provenance. Registration must not overwrite an existing certified model entry; write a new entry.
8. **Certify before serving.** Run Cipher Platform's existing model certification gate and store the verdict with the existing certification state (the repository already has a certification roster/gate; see `E:\cipher-platform\AGENT_NOTES.md`, e.g. the `state/model-certifications.json` reference near line 431). Do not add the model to any serving roster or start Covert Engine against it until the certification verdict passes. The exact registry/certification function names and schema were not examined in this research; integration should read the existing code rather than invent a parallel registry.
9. **Failure handling.** Any failure (download, hash, architecture, registration) leaves the staging copy unusable; never mark a partially downloaded set as installed. A later retry can resume validated `.part` files only when the expected size/hash still match the manifest. Cleanup of rejected staging files is under product control; no automatic serving.

## 6. Limits and anonymous access

- **Anonymous access is enough for the public read path verified here**: search (endpoint 1), detail (2), options (3), file tree (4), and download (5) all returned HTTP 200 without any credential. The SDK README states public reads retry once without credentials so a stale token cannot hide public data. Gated/private repos are outside this verified path.
- **Search pagination quota**: `page_size` max 50 (observed `page_size=51` -> HTTP 400). OpenAPI states `page_number * page_size <= 3000`. Live check `page_size=50&page_number=61` (3,050) returned HTTP 403 with body `{"success":false,"code":"QuotaLimitExceed","message":"Quota limit exceeded: The model list query has exceeded the maximum allowed count (limit: 3000)..."}`. The client must stop at 3,000 results and proactively narrow search/filters; do not retry this 403.
- **Model file-listing cap**: `repo/files` has no pagination and silently truncates at 3,000 entries per response (SDK constant `REPO_FILES_TRUNCATION_LIMIT = 3000` and docstring). The SDK/client re-enumerates directory-by-directory when a recursive listing reaches the cap; a single non-recursive directory with 3,000 entries is still incomplete. The product should treat a listing that reaches the cap as incomplete, not as the full repository.
- **Rate limits**: the gateway emits `X-Ratelimit-Decision`, `X-Ratelimit-Decision-Us`, `X-Ratelimit-Total-Us`, `X-Ratelimit-Wait-Us` headers, but no numeric rate limit or quota schedule was found in the OpenAPI, the opened docs pages, or the SDK README. The SDK separates HTTP 403 permission errors from quota exhaustion (`QuotaExceededError`) and does not retry exhausted quota. Treat a numeric requests/minute allowance, HTTP 429 behavior, and per-user/anonymous download quotas as UNVERIFIED; implement conservative client throttling and honor `Retry-After` if a server ever sends one.
- **Download quota / concurrency**: no published limit found. Download one file at a time or use low bounded concurrency; do not mirror repos or parallel-fetch all quants.

## 7. Official SDK versus plain HTTPS

- Official Python SDK exists:
  - `modelscope` on PyPI, observed version `1.40.3`, `requires_python >=3.10`, 565 `requires_dist` entries (heavy full framework package). Its `modelscope.hub.file_download` module retains `get_file_download_url()` using the plain `/api/v1/models/{id}/repo?Revision=...&FilePath=...` pattern.
  - `modelscope_hub` on PyPI, observed version `0.7.3`, summary "The official Python client to connect with ModelScope Hub." Its README describes HTTP Range resume, parallel range downloads, per-file retry/backoff, SHA-256 verification, file locks, offline mode, and the `ms-hub` CLI. The `modelscope.hub.api` module in the `modelscope` package is a thin compatibility shim that delegates to `modelscope_hub` (official raw source opened).
- **A plain HTTPS client can do everything this feature needs without either Python package**: search/detail/options/file tree are JSON GETs; download is a binary GET with `Range` and size/SHA-256 verification. Cipher Platform does not need to add a Python dependency or shell out to `modelscope`; the only non-obvious server behaviors to implement (documented in sections 3.4 and 6) are HTTP 200 + `Content-Range` resume, the lack of 416 past EOF, the 3,000-entry listing cap, and the 3,000-result search quota. The SDK remains the reference implementation for edge cases (truncated listings, retry budget, LFS resolve behavior).

## 8. UNVERIFIED / open items

Everything here is either not exercised or has no authoritative opened source; do not present it as fact in implementation:

1. **Full weight download / Range resume on an actual LFS GGUF**: no GGUF body was downloaded (constraint). HEAD on the 639 MB GGUF returned 200 with `Content-Length`, `Accept-Ranges`, and no redirect; Range behavior and exact-byte matching were proven only on README.md. Whether a real LFS weight GET redirects to a CDN that returns proper 206 / ETag (the SDK comment says the LFS CDN returns `X-Linked-ETag`) is UNVERIFIED. The endpoint-5 HEAD did not redirect and exposed no ETag.
2. **SHA-256 semantics for LFS blobs**: file-tree `Sha256` and `X-Linked-Etag` were confirmed to equal the actual SHA-256 of a non-LFS file (README.md); a weight LFS blob was not downloaded to confirm the same equality end-to-end. Official SDK source treats `X-Linked-Etag` as the object SHA-256.
3. **Immutable revision pinning**: only `Revision=master` was tested. Whether `Revision=<commit SHA or tag>` works for file tree/download, how to resolve the current commit SHA, and whether file-tree `Revision` values are repository HEAD or per-file last-commit are UNVERIFIED. Pinning is required for reproducible installs; resolve from existing API/revisions endpoint after inspecting it.
4. **Gated/private repository behavior**: only public models were tested. Exact anonymous response (401/403/404) for gated/private repos, and whether gated models can be accessed after approval without a token, are UNVERIFIED. Product should exclude them.
5. **Architecture values present in actual ModelScope GGUFs**: not read (no weight download, no Range read of weights). Do not assume repository names map to allow-list names; e.g. a Qwen3-named file may report an architecture not admitted by Covert Engine r8. The header parse is mandatory.
6. **Whether Covert Engine r8 requires any companion files for a GGUF** (e.g. `mmproj-*.gguf` for multimodal, external template/params): UNVERIFIED. Do not silently download sidecars; if certification/engine requires them, that is a product decision and engine-specific check.
7. **Minimal prefix size to reach `general.architecture` via Range**: UNVERIFIED; tokenizer metadata arrays can make the header large. A bounded preflight may fail on some files; fall back to parse-after-staging and refuse before registration.
8. **Exact KV-cache/resident memory overhead** and the safe headroom threshold below 15 GiB: no model was loaded in this research. The product needs the existing fit/KV estimator or a measured formula; 15 GiB is only the hard ceiling given for this host.
9. **Numeric rate limits, HTTP 429 behavior, anonymous download quotas, and concurrency limits**: no published values or responses observed. Only the 3,000 search-count quota 403 and the gateway's allow decision headers were observed.
10. **Official documentation for endpoint 4 and endpoint 6**: they are not present in the official OpenAPI document. Endpoint 4 is confirmed by live response and SDK source; endpoint 6 (resolve path) is confirmed by live HEAD/Range only, not by SDK source. It should be treated as an observed web route, not a stability guarantee.
11. **ModelScope docs pages** `/docs/models/download` and `/docs/model-service/API-Inference/intro` returned only site chrome to the page reader; no endpoint contract was extracted from them.
12. **Licence correctness**: observed metadata includes `other` for LFM and `apache-2.0` for unsloth Gemma-4 GGUF repos; the actual repository LICENSE/README/upstream terms were not audited. Legal suitability is for the operator to decide.
13. **Cipher registry and certification integration**: the exact functions, file format, and verdict vocabulary for registration/certification were not inspected; only the existence of the existing gate/roster in `AGENT_NOTES.md` was used.

## 9. Recommendation for the last feature (short)

Build the browser on plain HTTPS: `/openapi/v1/models` for search with `filter.library=gguf`, `/openapi/v1/models/{owner}/{repo}` for detail, `/api/v1/models/{owner}/{repo}/repo/files` for the file tree, and `/api/v1/models/{owner}/{repo}/repo?Revision=...&FilePath=...` for downloads. Do not recommend anything until the selected quant/shard set is complete, <= 15 GiB with headroom, public, and its GGUF `general.architecture` is in the Covert allow-list. Stage on E: or L: only, resume safely, verify file-tree SHA-256 and size, register atomically, and never expose the model to serving until certification passes.
