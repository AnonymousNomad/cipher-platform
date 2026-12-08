# Research notes

One note per question the plan requires Phase 1 to answer. Each note states what to do, why, what
not to do, open issues, dependencies and a threat matrix, and every source carries a provenance
label. `LOCAL` evidence outranks any web claim about this machine.

| # | note | question | answered from |
|---|---|---|---|
| Q1 | `q01-offload-planner.md` | how layers split between a 6 GB GPU and 16 GB RAM, and what each split costs | LOCAL (r7 placement, P4 admission envelope) + llama.cpp docs |
| Q2 | `q02-kv-prefix-reuse.md` | how a warm prefix survives across turns, what is evicted, measured hit rate | LOCAL (`records/P2_PREFIX_CACHE.md`) |
| Q3 | `q03-scheduler.md` | slot-based vs continuous batching for one user, one GPU, one warm session | llama.cpp server docs |
| Q4 | `q04-tool-call-grammar.md` | grammar-constrained decoding for tool schemas, and what breaks on small models | PRIOR-OPENED sources |
| Q5 | `q05-speculative-decoding.md` | draft-model selection and measured speedup on Pascal | PRIOR-OPENED sources |
| Q6 | `q06-cuda-pin.md` | the CUDA pin for Pascal and a loud failure when the GPU is not used | LOCAL (P4 record, r7 known_limits) |
| Q7 | `q07-pascal-quantization.md` | which quantisation family is right on this card, and KV cache cost | sources conflict — see the note |
| Q8 | `q08-harness-sync-gaps.md` | which parts of the accepted Harness Sync design are built and which are not | LOCAL (records, crates) |
| Q9 | `q09-accelerator-env-key.md` | whether `backend_policy` compensates for `accelerator: null` | LOCAL (`host.rs`, `engine.rs`) |
| Q10 | `q10-battery-fit.md` | whether the five batteries are the right instrument for the models he will run | LOCAL (battery sources) |
| Q11 | `q11-harness-improvement.md` | what the existing harness and orchestrator are worth | LOCAL (design brief, gap register) |
| Q12 | `q12-memory-and-identity.md` | which memory layers exist and what is missing for one identity across models | LOCAL (`E:\CipherHome`) + Chronicles concepts |
| Q13 | `q13-cloud-terms.md` | AMD and NVIDIA terms on the official pages | PRIOR-OPENED official pages |
| Q14 | `q14-wsl2-cost.md` | WSL2 memory and CPU cost beside a model server on 16 GB | PRIOR-OPENED sources |
| Q15 | `q15-status-vocabulary.md` | how the roster labels map onto the dossier's truthful states | LOCAL (`registry.mjs`, dossier types) |

## Questions the plan asked that are now answered differently

- **Q6 assumed CUDA.** The certified build ships **Vulkan** and no CUDA backend; the own runtime's
  CUDA backend was built and qualified a month earlier. Both facts are in `q06-cuda-pin.md`.
- **Q1 assumed no placement planner exists.** Two do: `gguf::plan_placement` in r7 and the
  admission envelope in P4. The work is to unify them, not to invent one.
- **Q9 assumed the accelerator was invisible to the environment key.** It is — but the gap is
  wider than the plan thought, because a Vulkan run has no representation at all.
