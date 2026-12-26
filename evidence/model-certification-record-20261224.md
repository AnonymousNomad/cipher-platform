# Model certification record — what it proves and what it does not, 2026-12-24

Scope: the goal's DONE-WHEN item "a model is served from measured evidence, and an unmeasured model
is never served silently". Read-only inspection of the live record
`E:\CipherHome\state\model-certifications.json` (4,826 bytes, schema
`cipher-model-certifications/1`) and of `src/models/certification.mjs`.

## 1. The live record (MEASURED)

| tier | verdict | certified_at | model digest |
|---|---|---|---|
| cipher | CERTIFIED | 2026-11-17 17:25 | f9dbbe3bdf39… |
| cipher-omni | CERTIFIED | 2026-11-20 17:50 | 9f8d30e9d4fd… |
| nemotron-3.5-bolt-e4b | CERTIFIED | 2026-12-23 05:24 | 84ff34f5834b… |
| glm-4.7-flash-reap-23b-a3b | CERTIFIED | 2026-12-23 08:03 | ad1cc366e8f3… |
| gemma4-26b-a4b | CERTIFIED | 2026-12-23 20:38 | 90a918830420… |

The r8 engine build was certified 2026-12-22T23:35Z (`E:\covert-engine-r8\CERTIFICATION.json`), so
**two tiers carry a certification that predates the engine now serving them** (`cipher` on 11-17 and
`cipher-omni` on 11-20), and three were certified in the r8 era. This matches the README's own
sentence and dates it.

## 2. What the recorder writes (MEASURED)

`recordCertification` in `src/models/certification.mjs` writes exactly these fields:

    tier_id, label, model_sha256, artifact_sha256, template_identity, arch_family,
    quantization, file_name, certified_at, verdict, probes, notes

**There is no engine field.** A certification in this record is bound to a model digest and a date,
not to the engine build or engine binary it was measured on. The certified gate pins the engine
separately (`src/engine/certified-identity.mjs`), so the two are never joined in the record.

## 3. What that means for the DONE-WHEN item

- "An unmeasured model is never served silently" — **holds**: the gate admits a digest only if it
  equals the pinned resident digest or a digest in this record, and the recorder refuses anything
  that is not a 4/4 battery.
- "A model is served from measured evidence" — **partly**: the evidence proves that this artifact
  passed a 4/4 battery at a date, not that it passed on the engine that is serving it now. For the
  resident tier that is a certification from 2026-11-17, before the r8 cutover.

## 4. What closes it

1. Re-run the 4-probe battery for `cipher` and `cipher-omni` on r8 (`scripts/certify-tier.mjs`
   `<tier>`; it is written against this machine's token paths). Two runs, no new download.
2. Add `engine_build_id` (and ideally the engine binary SHA-256) to the entry
   `recordCertification` writes, so every certification names the engine it was measured on. That is
   a one-field change in the recorder plus the callers that build the entry, and it is what makes
   the record answer the question without inference from dates.

**Status: the item stays PARTIAL. Nothing here was run: the daemon is stopped at the operator's
request, and re-running a battery loads the engine.**
