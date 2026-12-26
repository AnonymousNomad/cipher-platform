---
license: mit
base_model: deepseek-ai/DeepSeek-V4.1-Flash-1214
base_model_relation: quantized
quantized_by: AtomicChat
pipeline_tag: text-generation
library_name: gguf
tags:
- atomic-chat
- deepseek
- deepseek41
- gguf
- gsq
- rco
- uncensored
- abliteration
- refusal-direction
---

# Read our guide: [How to Run DeepSeek V4.1 Flash 1214 Uncensored Locally](https://atomic.chat/blog/guides/how-to-run-deepseek-v4-1-flash-uncensored-locally?utm_source=huggingface&utm_medium=referral&utm_campaign=hf_deepseek_v4_1_flash_1214_uncensored_gsq_rco&utm_content=h1_guide)
<div>
  <p style="margin: 0 0 0px 0; margin-top: 0px;">
    <em>Run DeepSeek V4.1 Flash 1214 locally with text and images.</em>
  </p>
  <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 10px; margin-bottom: 10px;">
    <a href="https://atomic.chat/?utm_source=huggingface&utm_medium=referral&utm_campaign=hf_deepseek_v4_1_flash_1214_uncensored_gsq_rco&utm_content=btn_atomic"><img src="https://huggingface.co/AtomicChat/Qwen3.8-27B-GGUF/resolve/main/btn_atomic.png" width="162" alt="Atomic Chat"></a>
    <a href="https://discord.gg/8wGSsvmg4V"><img src="https://huggingface.co/AtomicChat/Qwen3.8-27B-GGUF/resolve/main/btn_discord.png" width="119" alt="Discord"></a>
    <a href="https://github.com/AtomicBot-ai/Atomic-Chat"><img src="https://huggingface.co/AtomicChat/Qwen3.8-27B-GGUF/resolve/main/btn_github.png" width="115" alt="GitHub"></a>
    <a href="https://x.com/atomic_chat_hq"><img src="https://huggingface.co/AtomicChat/Qwen3.8-27B-GGUF/resolve/main/btn_x.png" width="108" alt="X"></a>
  </div>
  <div style="margin: 0 0 10px 0;"><a href="https://aimlapi.com/deepseek-v4-1-flash-1214-uncensored?utm_campaign=deepseek-v4-1-flash-1214-uncensored&amp;utm_medium=referral&amp;utm_source=huggingface&amp;utm_content=deepseek-v4.1-flash-1214-uncensored-gsq-rco-gguf_btn"><img src="https://huggingface.co/AtomicChat/Qwen3.8-27B-GGUF/resolve/main/btn_api.png" width="156" alt="Try via API" style="margin: 0;"></a></div>
  <ul style="margin: 0;">
    <li><a href="https://atomic.chat/?utm_source=huggingface&amp;utm_medium=referral&amp;utm_campaign=hf_deepseek_v4_1_flash_1214_uncensored_gsq_rco&amp;utm_content=bullet_app">Atomic Chat</a> is the best way to run it locally. It also runs in <a href="#running-it">llama.cpp</a>.</li>
    <li>For a smaller download, try <a href="https://huggingface.co/AtomicChat/DeepSeek-V4.1-Flash-1214-GSQ-RCO-GGUF">GSQ-RCO</a>. For the previous version, see <a href="https://huggingface.co/AtomicChat/DeepSeek-V4.1-Flash-1017-Uncensored-GSQ-RCO-GGUF">Flash 1017 Uncensored</a>.</li>
  </ul>
</div>

# DeepSeek-V4.1-Flash-1214 Uncensored · GSQ-RCO

All six builds have the edit baked in. Download the seven matching shards for one build and open the first shard. **Do not load the [standalone LoRA](./lora/DeepSeek-V4.1-Flash-1214-Uncensored-LoRA.gguf) again.** The `Q2_K-Fast/` folder mirrors the seven Q2_K-Fast files at the repository root.

| Build (first shard) | Engram table | Download |
|---|---|---:|
| [`IQ2_XXS-Engram-Q3_K`](./DeepSeek-V4.1-Flash-1214-GSQ-RCO-IQ2_XXS-Engram-Q3_K-00001-of-00007.gguf) | Q3_K | 222.88 GB |
| [`IQ1_M`](./DeepSeek-V4.1-Flash-1214-GSQ-RCO-IQ1_M-00001-of-00007.gguf) | IQ4_NL | 231.47 GB |
| [`IQ2_XS-Engram-Q2_K`](./DeepSeek-V4.1-Flash-1214-GSQ-RCO-IQ2_XS-Engram-Q2_K-00001-of-00007.gguf) | Q2_K | 246.09 GB |
| [`IQ2_XXS`](./DeepSeek-V4.1-Flash-1214-GSQ-RCO-IQ2_XXS-00001-of-00007.gguf) | IQ4_NL | 248.99 GB |
| [`IQ2_XS`](./DeepSeek-V4.1-Flash-1214-GSQ-RCO-IQ2_XS-00001-of-00007.gguf) | IQ4_NL | 292.17 GB |
| [`Q2_K-Fast`](./DeepSeek-V4.1-Flash-1214-GSQ-RCO-Q2_K-Fast-00001-of-00007.gguf) | IQ4_NL | 303.70 GB |

The sizes exclude the optional vision projector and DSpark draft model. [SHA-256 checksums](./SHA256SUMS) cover the model files, adapter and optional components.

## Running it

```bash
hf download AtomicChat/DeepSeek-V4.1-Flash-1214-Uncensored-GSQ-RCO-GGUF --include "DeepSeek-V4.1-Flash-1214-GSQ-RCO-Q2_K-Fast-*-of-00007.gguf" --local-dir ds-unc
llama-server -m ds-unc/DeepSeek-V4.1-Flash-1214-GSQ-RCO-Q2_K-Fast-00001-of-00007.gguf -ngl 99 --jinja -c 8192
```

## How the weights were merged

We merged the [rank-one adapter](./lora/DeepSeek-V4.1-Flash-1214-Uncensored-LoRA.gguf) into [AtomicChat's GSQ-RCO weights](https://huggingface.co/AtomicChat/DeepSeek-V4.1-Flash-1214-GSQ-RCO-GGUF/tree/b2a70d8f89091a067b597504f0c937904c83813a) at scale **2.0**. We applied 82 of its 122 tensor pairs across all 40 blocks, covering 40 `attn_output_b`, 40 `ffn_down_shexp` and two `engram_kv` projections. The merge uses FP32 arithmetic and converts the edited rows back to Q5_K. The 40 routed expert tensors retain their original quantized bytes. Loading the full adapter on the stock model also changes those experts.

Shards 1–3 are unchanged from the base. Shards 4–7 contain the edits. [Build details](./cards/merge.json) include the source revisions and tensor checksums.

We checked the file hashes, tensor layouts and merged weights. We checked text generation on `IQ2_XXS` with [Atomic Engine atomic-v0.1.66-r7](https://github.com/AtomicBot-ai/atomic-engine/releases/tag/atomic-v0.1.66-r7) (Linux CUDA 13, Maya DS4 1.2.16). We used one A100 80 GB with CPU offload and NVIDIA CUDA 13 compatibility libraries. The model identified Paris correctly but answered an initial Russian prompt in English and repeated itself. The other five builds have no generation test on this revision. Maya DS4 in this release supports IQ4_NL Engram tables. For the two compact builds with Q2_K or Q3_K tables, use llama.cpp. [Previous results](https://huggingface.co/AtomicChat/DeepSeek-V4.1-Flash-1214-Uncensored-GSQ-RCO-GGUF/blob/4f0023f5b4b80535cbcd73b75e12c07b648fca89/README.md) apply only to the earlier weights.

MIT, as the base model. Built by AtomicChat.
