# Licence texts read - 2026-12-21 (LICENCE GATE reading: redistribution / packaging)

Purpose: the goal's LICENCE GATE says read the licence texts for what actually ships and what is called, and record the reading, before any redistribution, embedding or commercial packaging. Earlier records only read README front-matter tags. This note records the texts themselves, opened 2026-12-21.

## 1. OpenMDW-1.1 (NVIDIA Nemotron-3.5-Bolt-E4B, unsloth GGUF)
- Source read: https://openmdw.ai/license/1-1/ (fetched 2026-12-21T16:52:39Z).
- Title: "OpenMDW License Agreement, version 1.1 (OpenMDW-1.1)". Copyright The Linux Foundation and its contributors.
- What it actually says:
  - By exercising rights under it you accept the terms.
  - "Model Materials" = the ML model(s) (architecture and parameters) plus all related artifacts (data, documentation, software) provided under it.
  - Permission is granted **free of charge, to deal in the Model Materials without restriction**, including under copyright, patent, database and trade secret rights embodied in them. (No non-commercial, no field-of-use, no monthly-user cap in the text.)
  - ON DISTRIBUTION: if you distribute any portion of the Model Materials you must retain (1) a copy of the agreement, and (2) all copyright notices and other notices of origin applicable to your distribution.
  - Patent/copyright-litigation termination clause: filing or participating in a suit asserting the Model Materials infringe terminates your rights (unless it was a response to a suit brought against you first).
  - Outputs: the agreement **imposes no restrictions or obligations on use, modification or sharing of outputs** generated with the Model Materials.
  - "AS IS" warranty disclaimer; the user is solely responsible for clearing third-party rights; no liability for providers.
- Reading for Cipher: Bolt E4B is a quant of nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-BF16 declared openmdw-1.1 by NVIDIA's own model card and by the unsloth GGUF front-matter. **Permissive for any use, including commercial, with one obligation if we redistribute the weights themselves (or a derivative pack): carry a copy of OpenMDW-1.1 and the notices of origin.** Merely calling it locally for inference is not distribution. Outputs are unrestricted.

## 2. Gemma 4 licence (the link the Gemma-4-26B-A4B ultra-uncensored-heretic README points at)
- Source read: https://ai.google.dev/gemma/docs/gemma_4_license -> redirects to https://gemma.ai/resources/apache-2/ (fetched 2026-12-21T19:03:36Z; markdown rendition https://gemma.ai/resources/apache-2.md.txt fetched too).
- **What the page actually is (changed from my prior record):** the page is titled "Apache License 2.0" and its body is the standard Apache License, Version 2.0, January 2004 text (TERMS AND CONDITIONS 1-9, END OF TERMS AND CONDITIONS). It is NOT the Gemma Terms of Use.
- RECORD CORRECTION: my 2026-12-21 morning note said "links Google Gemma 4 licence -> treat as Gemma-4-licence-bound derivative (same as the resident E4B Heretic)". The link now lands on Apache-2.0. That is consistent with the heretic GGUF's own `license: apache-2.0` front-matter tag. The Gemma 4 documentation at gemma.ai has a separate "Terms of use" page (https://gemma.ai/resources/terms/) and "Prohibited use" page; those were NOT opened in this reading and are not the licence link the model card gives.
- Reading for Cipher: under Apache-2.0, use, reproduction, modification and distribution are permitted (including commercially) subject to the standard Apache conditions: retain copyright/license notices, state significant changes, include a copy of the licence when redistributing, and the patent-termination clause. Outputs unrestricted. **A separate Gemma Terms of Use page exists on the same site; whether Google attaches any additional terms to the Gemma 4 weights beyond the Apache-2.0 licence page is NOT ESTABLISHED by this reading - open https://gemma.ai/resources/terms/ before any redistribution of the Gemma weights themselves. Local personal use is unaffected.**
- Applies to: gemma4-26b-a4b-uncensored-heretic; also worth checking the resident gemma4-e4b heretic card points to the same page (it did, per earlier record).

## 3. Status of the other new downloads (not read yet - unchanged from earlier record)
- Inkling-2-Mini: licence text not yet read.
- GLM-4.7-Flash-REAP: MIT tag unverified (text not read).
- Z-Image Turbo: licence text not yet read.
- Qwen4 35B official / Swift quant: prior record only; not re-read here.

## Bottom line for the LICENCE GATE
- We ship NO model weights in the repository. The platform calls them locally. No redistribution is planned in the product.
- If weights are ever bundled: OpenMDW-1.1 requires the licence copy + notices; Apache-2.0 requires the licence copy + notices + change statement; Gemma pages need the Terms of Use page opened first.
- No claim beyond the two texts actually read here. Recorded: D196.
