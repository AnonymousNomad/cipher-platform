---
base_model: medismera/LFM3-VL-2B-Surgical-Abliterated
language:
- en
library_name: transformers
license: other
mradermacher:
  readme_rev: 1
quantized_by: mradermacher
tags:
- abliterated
- uncensored
- surgical-alignment
- causal-lm
- safetensors
---
## About

<!-- ### quantize_version: 2 -->
<!-- ### output_tensor_quantised: 1 -->
<!-- ### convert_type: hf -->
<!-- ### vocab_type:  -->
<!-- ### tags:  -->
<!-- ### quants:  x-f16 Q4_K_S Q2_K Q8_0 Q6_K Q3_K_M Q3_K_S Q3_K_L Q4_K_M Q5_K_S Q5_K_M IQ4_XS -->
<!-- ### quants_skip:  -->
<!-- ### skip_mmproj:  -->
static quants of https://huggingface.co/medismera/LFM3-VL-2B-Surgical-Abliterated

<!-- provided-files -->

***For a convenient overview and download list, visit our [model page for this model](https://hf.tst.eu/model#LFM3-VL-2B-Surgical-Abliterated-GGUF).***

weighted/imatrix quants are available at https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-i1-GGUF
## Usage

If you are unsure how to use GGUF files, refer to one of [TheBloke's
READMEs](https://huggingface.co/TheBloke/KafkaLM-70B-German-V0.1-GGUF) for
more details, including on how to concatenate multi-part files.

## Provided Quants

(sorted by size, not necessarily quality. IQ-quants are often preferable over similar sized non-IQ quants)

| Link | Type | Size/GB | Notes |
|:-----|:-----|--------:|:------|
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.mmproj-Q8_0.gguf) | mmproj-Q8_0 | 0.3 | multi-modal supplement |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.mmproj-f16.gguf) | mmproj-f16 | 0.5 | multi-modal supplement |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.Q2_K.gguf) | Q2_K | 0.9 |  |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.Q3_K_S.gguf) | Q3_K_S | 1.0 |  |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.Q3_K_M.gguf) | Q3_K_M | 1.0 | lower quality |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.Q3_K_L.gguf) | Q3_K_L | 1.1 |  |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.IQ4_XS.gguf) | IQ4_XS | 1.1 |  |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.Q4_K_S.gguf) | Q4_K_S | 1.2 | fast, recommended |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.Q4_K_M.gguf) | Q4_K_M | 1.2 | fast, recommended |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.Q5_K_S.gguf) | Q5_K_S | 1.3 |  |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.Q5_K_M.gguf) | Q5_K_M | 1.4 |  |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.Q6_K.gguf) | Q6_K | 1.5 | very good quality |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.Q8_0.gguf) | Q8_0 | 1.9 | fast, best quality |
| [GGUF](https://huggingface.co/mradermacher/LFM3-VL-2B-Surgical-Abliterated-GGUF/resolve/main/LFM3-VL-2B-Surgical-Abliterated.f16.gguf) | f16 | 3.6 | 16 bpw, overkill |

Here is a handy graph by ikawrakow comparing some lower-quality quant
types (lower is better):

![image.png](https://www.nethype.de/huggingface_embed/quantpplgraph.png)

And here are Artefact2's thoughts on the matter:
https://gist.github.com/Artefact2/b5f810600771265fc1e39442288e8ec9

## FAQ / Model Request

See https://huggingface.co/mradermacher/model_requests for some answers to
questions you might have and/or if you want some other model quantized.

## Thanks

I thank my company, [nethype GmbH](https://www.nethype.de/), for letting
me use its servers and providing upgrades to my workstation to enable
this work in my free time.

<!-- end -->
