# Licence gate — 2026-12-24

Two open licence items for Cipher Platform, read and recorded on 2026-12-24.
Product repo: `E:\pc-manager`. Notes evidence: `E:\cipher-platform\evidence`.

Labels used below:

- **MEASURED** — the item was opened in this session (URL or local path given).
- **NOT_VERIFIED** — not opened, not established, or outside what was read.

---

## Item 1 — Default model: Gemma 4 E4B heretic GGUF

Portable artifact's first-run bootstrap points the user's own machine at the Hugging Face
repository `llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF` and downloads
`gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`. Cipher redistributes no weights.

### Measured facts

1. **MEASURED** — Model card metadata at
   `https://huggingface.co/api/models/llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF`:
   `cardData.license = "apache-2.0"`, `cardData.license_link =
   "https://ai.google.dev/gemma/docs/gemma_4_license"`, `gated: false`, `sha:
   93619707525a1c3d95ca011b4058ac0907043be5`. The raw `README.md`
   (`https://huggingface.co/llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF/raw/main/README.md`)
   repeats the same front matter (`license: apache-2.0`, `license_link:
   https://ai.google.dev/gemma/docs/gemma_4_license`), and its model-card body states
   `License: Apache 2.0 | Authors: Google DeepMind`.
2. **MEASURED** — Repository file tree at
   `https://huggingface.co/api/models/llmfan46/gemma-4-E4B-it-ultra-uncensored-heretic-GGUF/tree/main`:
   `.gitattributes`, `README.md`, and seven `.gguf` files. **No `LICENSE` file is present in the
   repository.** `gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` is 5,335,289,696 bytes.
   The card describes the model as an abliterated derivative of `google/gemma-4-E4B-it` made with
   Heretic v1.2.0.
3. **MEASURED** — `https://ai.google.dev/gemma/docs/gemma_4_license` opens the "Gemma 4 license"
   page, whose text is the Apache License 2.0 (the page links to
   `https://gemma.ai/resources/apache-2/#apache-license-20`). Its markdown body at
   `https://gemma.ai/resources/apache-2.md.txt` (9,757 characters) is the unmodified Apache
   License, Version 2.0, January 2004, ending at `END OF TERMS AND CONDITIONS`; **no additional
   Gemma clauses appear**.
4. **MEASURED** — Google's "Gemma Terms of Use" page (`https://ai.google.dev/gemma/terms`)
   resolves to `https://gemma.ai/resources/terms/`; markdown at
   `https://gemma.ai/resources/terms.md.txt` (10,162 characters), "Last modified: April 1, 2026".
   Its opening states: *"The terms below apply to Gemma models listed in the Appendix at bottom
   of this page. For Gemma 4 terms, see the Gemma 4 license."* The Appendix lists Gemma 1, 1.1,
   2, 3, 3n, FunctionGemma, EmbeddingGemma, PaliGemma, PaliGemma 2, ShieldGemma, ShieldGemma 2,
   CodeGemma, CodeGemma 1.1, Gemma 2 JPN, DataGemma RIG/RAG, RecurrentGemma, Gemma Scope,
   Gemma-APS, T5Gemma, VaultGemma, T5Gemma 2, TranslateGemma — **Gemma 4 is not listed**.
5. **MEASURED** — Official Gemma 4 model card at `https://gemma.ai/models/gemma-4/model-card.md.txt`
   states `**License**: Apache 2.0 | Authors: Google DeepMind`, and lists the E4B variant among
   the Gemma 4 open-weights sizes.

### What the terms require (as read)

- **Gemma 4 is under the Apache License 2.0**, with the "Gemma 4 license" page carrying only the
  Apache text. The model card's `license: apache-2.0` / `license_link: <Gemma 4 license page>` is
  therefore **consistent**: the link is the Gemma 4 licence page, which is Apache-2.0.
- **Downloading and running** the model: Apache 2.0 grants a perpetual, royalty-free copyright
  and patent licence to use, reproduce, modify and distribute the Work. It imposes no
  attribution or notice condition on mere use, and contains **no use-restriction clause**.
- **If the weights are redistributed** (Apache 2.0 Section 4): recipients must receive a copy of
  the licence (4(a)); modified files must carry prominent change notices (4(b)); copyright,
  patent, trademark and attribution notices must be retained in the source (4(c)); any NOTICE
  file must be reproduced (4(d)). Section 6 grants no trademark/endorsement rights. As an
  abliterated derivative, the GGUF is a modified work, so redistribution of the weights would
  engage 4(b) (a duty of whoever redistributes them — not Cipher, which copies none).
- **Gemma Terms of Use**: by their own text they apply to the Appendix models, not Gemma 4, and
  redirect Gemma 4 to the Apache-2.0 licence. The older Gemma Terms' Section 3.1 redistribution
  notice and Section 3.2 use restrictions (Prohibited Use Policy) are therefore not stated as
  Gemma 4's terms by these pages.

### What this means for Cipher

Cipher redistributes nothing: the portable first-run bootstrap causes the **user's own machine**
to fetch the GGUF from Hugging Face. No weights are in the repository, in the portable ZIP, or
served by Cipher. The licence relationship for the download is between the user and the upstream
repository under Apache-2.0 (as declared by the model card). Cipher publishes no implication of
Google endorsement and grants no rights to the weights.

### NOT_VERIFIED

- Whether Google separately asserts its Prohibited Use Policy
  (`https://gemma.ai/resources/prohibited-use/`) applies to Gemma 4 — that page was not opened;
  the Terms of Use markdown that was read points Gemma 4 to the Apache-2.0 licence instead.
- Whether the uploader (`llmfan46`) has satisfied Apache-2.0 Section 4(b) change-notice obligations
  on the derivative weights — the repository carries no modified-file notice beyond the README's
  abliteration description; uploader-side compliance was not independently verified.
- Whether the GGUF bytes match the advertised build — the 5.3 GB file was not downloaded.

---

## Item 2 — `libomp.dll` in the Covert Engine r8 runtime

### Local measurements

- **MEASURED** — `E:\covert-engine-r8\libomp.dll` exists, 856,064 bytes, SHA-256
  `1e4222f195d84e7355109d778e751dfe3c085e42c947f7fe3d7853181329dd40`.
  Version resource: ProductName "LLVM* OpenMP* Runtime Library", CompanyName "LLVM",
  FileVersion 20140926, ProductVersion 5.0, FileDescription "LLVM* OpenMP* Runtime Library",
  Comments "LLVM* OpenMP* Performance Library version 5.0.20140926 for Intel(R) 64 architecture
  built on No_Timestamp", LegalCopyright empty.
- **MEASURED** — Directory listing of `E:\covert-engine-r8` (22 files: `covert-engine.exe`,
  `CERTIFICATION.json`, the llama.cpp/ggml DLLs, `libomp.dll`): **no licence file is present in
  the runtime directory.**
- **MEASURED** — `E:\covert-engine-r8\CERTIFICATION.json` names the runtime's llama build as
  `b12969 (ggml-org release 74e7f4465, llama-b12969-bin-win-vulkan-x64)` and lists only
  `llama.dll`'s SHA-256 pinned.

### Upstream source and licence file obtained

- **MEASURED** — `https://raw.githubusercontent.com/ggml-org/llama.cpp/master/ggml/CMakeLists.txt`
  line 252: `option(GGML_OPENMP_FETCH "ggml: fetch LLVM OpenMP" OFF)`.
- **MEASURED** — `https://raw.githubusercontent.com/ggml-org/llama.cpp/master/ggml/src/CMakeLists.txt`
  lines 227–337 (`GGML_OPENMP_FETCH` implementation): it pins
  `GGML_OPENMP_LLVM_VERSION "22.1.8"`, downloads the LLVM 22.1.8 Windows installer and extracts
  `libomp.dll`/`libomp.lib`/`omp.h`; it downloads the licence from
  `https://raw.githubusercontent.com/llvm/llvm-project/llvmorg-${GGML_OPENMP_LLVM_VERSION}/openmp/LICENSE.TXT`
  with expected SHA-256 `fdad1758a9e1f9d5a81e18879b3406772115edc92c24bfa36b70c654f325e8e4`
  (lines 259–260, 301–311), then copies it beside `libomp.dll` as `LICENSE-LLVM-OpenMP`
  (lines 328–334).
- **MEASURED** — Release asset `llama-b12969-bin-win-vulkan-x64.zip` at
  `https://github.com/ggml-org/llama.cpp/releases/download/b12969/llama-b12969-bin-win-vulkan-x64.zip`
  is 38,595,017 bytes (downloaded to a temp directory and listed with `tar.exe -tf`). Its entries
  include both `libomp.dll` and `LICENSE-LLVM-OpenMP`.
- **MEASURED** — Extracted from that zip:
  - `libomp.dll` SHA-256 = `1e4222f195d84e7355109d778e751dfe3c085e42c947f7fe3d7853181329dd40`,
    **byte-identical to `E:\covert-engine-r8\libomp.dll`**.
  - `LICENSE-LLVM-OpenMP` SHA-256 =
    `fdad1758a9e1f9d5a81e18879b3406772115edc92c24bfa36b70c654f325e8e4`, equal to ggml's pinned
    `GGML_OPENMP_LICENSE_SHA256`.
  - The file fetched directly from
    `https://raw.githubusercontent.com/llvm/llvm-project/llvmorg-22.1.8/openmp/LICENSE.TXT` has
    the same SHA-256 `fdad1758a9e1f9d5a81e18879b3406772115edc92c24bfa36b70c654f325e8e4`, so the
    shipped licence file's text **is** the LLVM 22.1.8 `openmp/LICENSE.TXT` text.
- **MEASURED** — The version-resource file
  `https://raw.githubusercontent.com/llvm/llvm-project/llvmorg-22.1.8/openmp/runtime/src/libomp.rc.var`
  builds its FileVersion from `@LIBOMP_VERSION_MAJOR@`, `@LIBOMP_VERSION_MINOR@`,
  `@LIBOMP_VERSION_BUILD_YEAR@`, `@LIBOMP_VERSION_BUILD_MONTH_DAY@` and its Comments from
  `@LIBOMP_VERSION_BUILD@`, i.e. the 5.0.20140926 resource strings are generated at build time.
- **MEASURED** — Temp download and extraction were removed after hashing.

### Licence text recorded (exact; SHA-256 `fdad1758a9e1f9d5a81e18879b3406772115edc92c24bfa36b70c654f325e8e4`)

Source: `https://raw.githubusercontent.com/llvm/llvm-project/llvmorg-22.1.8/openmp/LICENSE.TXT`
(the same text is `LICENSE-LLVM-OpenMP` inside `llama-b12969-bin-win-vulkan-x64.zip`).

```text
==============================================================================
The LLVM Project is under the Apache License v2.0 with LLVM Exceptions:
==============================================================================

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

    TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

    1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

    2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

    3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

    4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

    5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

    6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

    7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

    8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

    9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

    END OF TERMS AND CONDITIONS

    APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

    Copyright [yyyy] [name of copyright owner]

    Licensed under the Apache License, Version 2.0 (the "License");
    you may not use this file except in compliance with the License.
    You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

    Unless required by applicable law or agreed to in writing, software
    distributed under the License is distributed on an "AS IS" BASIS,
    WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
    See the License for the specific language governing permissions and
    limitations under the License.


---- LLVM Exceptions to the Apache 2.0 License ----

As an exception, if, as a result of your compiling your source code, portions
of this Software are embedded into an Object form of such source code, you
may redistribute such embedded portions in such Object form without complying
with the conditions of Sections 4(a), 4(b) and 4(d) of the License.

In addition, if you combine or link compiled forms of this Software with
software that is licensed under the GPLv2 ("Combined Software") and if a
court of competent jurisdiction determines that the patent provision (Section
3), the indemnity provision (Section 9) or other Section of the License
conflicts with the conditions of the GPLv2, you may retroactively and
prospectively choose to deem waived or otherwise exclude such Section(s) of
the License, but only in their entirety and only with respect to the Combined
Software.

==============================================================================
Software from third parties included in the LLVM Project:
==============================================================================
The LLVM Project contains third party software which is under different license
terms. All such code will be identified clearly using at least one of two
mechanisms:
1) It will be in a separate directory tree with its own `LICENSE.txt` or
   `LICENSE` file at the top containing the specific license and restrictions
   which apply to that software, or
2) It will contain specific license and restriction terms at the top of every
   file.

==============================================================================
Legacy LLVM License (https://llvm.org/docs/DeveloperPolicy.html#legacy):
==============================================================================

The software contained in this directory tree is dual licensed under both the
University of Illinois "BSD-Like" license and the MIT license.  As a user of
this code you may choose to use it under either license.  As a contributor,
you agree to allow your code to be used under both.  The full text of the
relevant licenses is included below.

In addition, a license agreement from the copyright/patent holders of the
software contained in this directory tree is included below.

==============================================================================

University of Illinois/NCSA
Open Source License

Copyright (c) 1997-2019 Intel Corporation

All rights reserved.

Developed by:
    OpenMP Runtime Team
    Intel Corporation
    http://www.openmprtl.org

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal with
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

    * Redistributions of source code must retain the above copyright notice,
      this list of conditions and the following disclaimers.

    * Redistributions in binary form must reproduce the above copyright notice,
      this list of conditions and the following disclaimers in the
      documentation and/or other materials provided with the distribution.

    * Neither the names of Intel Corporation OpenMP Runtime Team nor the
      names of its contributors may be used to endorse or promote products
      derived from this Software without specific prior written permission.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.  IN NO EVENT SHALL THE
CONTRIBUTORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS WITH THE
SOFTWARE.

==============================================================================

Copyright (c) 1997-2019 Intel Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

==============================================================================

Intel Corporation

Software Grant License Agreement ("Agreement")

Except for the license granted herein to you, Intel Corporation ("Intel") reserves
all right, title, and interest in and to the Software (defined below).

Definition

"Software" means the code and documentation as well as any original work of
authorship, including any modifications or additions to an existing work, that
is intentionally submitted by Intel to llvm.org (http://llvm.org) ("LLVM") for
inclusion in, or documentation of, any of the products owned or managed by LLVM
(the "Work"). For the purposes of this definition, "submitted" means any form of
electronic, verbal, or written communication sent to LLVM or its
representatives, including but not limited to communication on electronic
mailing lists, source code control systems, and issue tracking systems that are
managed by, or on behalf of, LLVM for the purpose of discussing and improving
the Work, but excluding communication that is conspicuously marked otherwise.

1. Grant of Copyright License. Subject to the terms and conditions of this
   Agreement, Intel hereby grants to you and to recipients of the Software
   distributed by LLVM a perpetual, worldwide, non-exclusive, no-charge,
   royalty-free, irrevocable copyright license to reproduce, prepare derivative
   works of, publicly display, publicly perform, sublicense, and distribute the
   Software and such derivative works.

2. Grant of Patent License. Subject to the terms and conditions of this
   Agreement, Intel hereby grants you and to recipients of the Software
   distributed by LLVM a perpetual, worldwide, non-exclusive, no-charge,
   royalty-free, irrevocable (except as stated in this section) patent license
   to make, have made, use, offer to sell, sell, import, and otherwise transfer
   the Work, where such license applies only to those patent claims licensable
   by Intel that are necessarily infringed by Intel's Software alone or by
   combination of the Software with the Work to which such Software was
   submitted. If any entity institutes patent litigation against Intel or any
   other entity (including a cross-claim or counterclaim in a lawsuit) alleging
   that Intel's Software, or the Work to which Intel has contributed constitutes
   direct or contributory patent infringement, then any patent licenses granted
   to that entity under this Agreement for the Software or Work shall terminate
   as of the date such litigation is filed.

Unless required by applicable law or agreed to in writing, the software is
provided on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
either express or implied, including, without limitation, any warranties or
conditions of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
PARTICULAR PURPOSE.

==============================================================================

```

### What the licence is and what it requires

- The LLVM Project is under the **Apache License v2.0 with LLVM Exceptions**. The same file also
  reproduces the **Legacy LLVM License**: the University of Illinois/NCSA Open Source License and
  the MIT license, each "Copyright (c) 1997-2019 Intel Corporation", developed by the OpenMP
  Runtime Team, Intel Corporation — dual-licensed, the user may choose either — plus the **Intel
  Corporation Software Grant License Agreement**.
- Distribution obligations under Apache-2.0 Section 4 apply to anyone redistributing the binary:
  include a copy of the licence (4(a)); carry change notices for modified files (4(b)); retain
  notices (4(c)); reproduce any NOTICE file (4(d)). The LLVM Exception waives 4(a), 4(b), 4(d)
  only for portions embedded into Object form as a result of compiling your own source code; it
  does not on its face remove the duty to accompany a distributed `libomp.dll` with the licence.
  The legacy NCSA/MIT text likewise requires the notice be reproduced in binary documentation.
- **Practical consequence, not yet actioned (outside this slice):** the upstream b12969 release
  ships `LICENSE-LLVM-OpenMP` beside `libomp.dll`; `E:\covert-engine-r8` (and therefore
  `runtime/covert-engine/` in the portable artifact) omits it. To satisfy the notice requirement
  the licence file should be shipped with the artifact alongside `libomp.dll`, or its text
  reproduced in the artifact's third-party notices.

### Still NOT_VERIFIED

- Why the LLVM 22.1.8-built `libomp.dll` reports build date `20140926` in its version resource:
  the source that sets `LIBOMP_VERSION_BUILD` was not opened. The licence claim here does not
  rest on that date; it rests on the byte-identical SHA-256 match with the official b12969
  release asset and the matching pinned `GGML_OPENMP_LICENSE_SHA256` of the licence text.
- Not established: whether an older 2014 runtime could carry this same hash — the identical-hash
  provenance to the b12969 release is the evidence available and was measured directly.
