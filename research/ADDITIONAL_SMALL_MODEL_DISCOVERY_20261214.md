# Additional small-model discovery from the existing HF sweep

Date: 2026-12-14. Status: **DISCOVERY ONLY / PRIMARY-SOURCE REVIEW STILL REQUIRED.**

## Why this exists

The 2026-12-07 `research/hf-sweep-2026-12-07.json` dataset contains **2,084 repositories**. The first lineup covered only a narrow subset. This local metadata pass prevents other small-model families from disappearing merely because they were absent from the first shortlist.

The dataset's actual schema is `id / date / dl / likes / lic / hint / quants / nfiles / source`. It does **not** contain per-file byte totals or architecture fields. An earlier attempted `arch`/`files` analysis therefore found no valid result and was not used as evidence.

## Leads not adequately covered by the first lineup

| repository | discovery metadata | why it merits a bounded check |
|---|---|---|
| `prism-ml/Ternary-Bonsai-2-9B-gguf` | 9B, Apache-2.0, 2,334,244 downloads | Ternary weight format may alter the memory/quality tradeoff; architecture and actual total size unverified |
| `prism-ml/Ternary-Bonsai-2-2B-gguf` and `Ternary-Bonsai-2-4B-gguf` | 2B/4B, Apache-2.0 | Possible CPU companions; quality evidence unknown |
| `ornith-ai/Ornith-1.5-9B-GGUF` | 9B, MIT, 4,904,886 downloads | High-discovery small model already assigned to the Qwen/MoE lane for derivation/quality checks |
| `mradermacher/Ornith-1.5-9B-uncensored-GGUF` | 9B, Apache-2.0 | Possible uncensored alternative; actual derivation and quality remain source-gated |
| `mradermacher/Cyber-Ornith-1.5-9B-OBLITERATED-i1-GGUF` | 9B, Apache-2.0 | Cybersecurity-specific candidate; must not be mistaken for a general coding winner |
| `peculiar-ragdoll/Sharp-Spark-X2.5-4B-GGUF` and `XHToken/Spark-X2.6-4B-GGUF` | 4B, Apache-2.0 | Small coding candidates absent from the first shortlist |
| `openbmb/MiniCPM5-2B-GGUF` | 2B, Apache-2.0 | Small multimodal/general candidate; architecture and task evidence required |
| `ibm-granite/granite-4.2-3b-GGUF` and `granite-4.2-8b-GGUF` | 3B/8B, Apache-2.0 | Additional enterprise/general candidates; no quality inference from vendor |
| `turintech/gemma-4-E2B-it-Artemis-GGUF` | 2B, Apache-2.0 | Possible small companion; derivative quality and provenance unverified |
| `turintech/Nemotron-3.5-Bolt-E4B-Artemis-GGUF` | 4B, licence other | Possible small reasoning companion; terms and architecture must be read |
| `empero-ai/Qwythos-9B-v2-GGUF` and `Qwythos-9B-Claude-Mythos-5-1M-GGUF` | 9B, Apache-2.0 | Long-context/creative derivative leads; derivation and coding relevance unknown |

These are **repository leads, not measured candidates**. Downloads and likes are discovery signals only, never quality evidence.

## Required next step

When a research lane is free, open the official model card, licence, config and `?blobs=true` file list for any lead that could change the final lineup. Compute complete model-shard totals and identify the actual base architecture and derivative lineage. If no primary evidence supports a meaningful role improvement, mark it WATCH or REJECT-FOR-NOW without spending more work.

No model was downloaded, loaded, served, owner-approved or promoted by this metadata pass.
