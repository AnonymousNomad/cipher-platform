# Phase 9 — wake-word model licence evidence

Date: 2026-12-12. Status: RESEARCHED with primary sources OPENED; redistribution/commercial packaging
remains LIMITED by provenance.

## Artifacts

- Runtime: sherpa-onnx 2.0.4 under `E:\CipherModels\sherpa`.
- Model: `sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20`.
- Local searches for `*LICENSE*`, `*NOTICE*` and `*README*` under that package returned **0 files**.

## Primary-source readings

1. **Publisher issue, OPENED:** https://github.com/k2-fsa/sherpa-onnx/issues/3802
   - Contributor `pkufool` wrote on 2026-10-08: “I updated the license in modelscope repo (Apache 2.0).”
   - The issue also records that the release archive contains no README or licence file.
2. **ModelScope page, OPENED:** https://www.modelscope.cn/models/pkufool/icefall-kws-zipformer-zh-en-3M-2025-12-20
   - The page shell was readable, but no licence text was extracted by this reader. The Apache-2.0
     declaration used here therefore comes from the publisher issue, not from an extracted page field.
3. **Runtime licence, OPENED:** https://raw.githubusercontent.com/k2-fsa/sherpa-onnx/master/LICENSE
   - Apache License 2.0. Section 4 requires giving recipients a copy of the licence, marking modified
     files, retaining copyright/attribution notices, and including any NOTICE file that ships.

## Verdict

- The model now has a publisher-backed **Apache-2.0 declaration**. This resolves the earlier
  'publisher licence unstated' finding.
- Nothing is redistributed by this record; current use is local measurement and runtime calls.
- **Commercial packaging or redistribution is NOT CLEARED by these sources alone.** Training-data
  provenance and the terms for `en.phone` were not established. The release archive also lacks the
  licence/notice files that a redistributor would need to carry. Before any packaging, record those
  terms and include the Apache licence and required attribution notices.
