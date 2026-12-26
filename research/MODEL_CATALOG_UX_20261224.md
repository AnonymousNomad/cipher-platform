# ToolNeuron vs PocketPal AI — model catalogue UX research (2026-12-24)

Lane: Cipher Platform model-browser rebuild (notes workspace only; no product code touched).
Labels: MEASURED = page/file opened this session (URL given); NOT_VERIFIED = not confirmed by an opened source.

## 1. The two products
- **ToolNeuron** — Android on-device AI app (GGUF chat, RAG, voice, image gen, embedded HTTP server). MIT.
  - MEASURED: https://raw.githubusercontent.com/Siddhesh2377/ToolNeuron/re-write/README.md , https://github.com/Siddhesh2377/ToolNeuron , https://tool-neuron.vercel.app/ (landing page, Google Play link, repo).
  - v3.0 rewrite lists "HuggingFace Explorer ... dynamic filter chips ... README rendered client-side ... gated repo detection" (MEASURED: https://github.com/Siddhesh2377/ToolNeuron/releases/tag/v3.0).
- **PocketPal AI** — iOS/Android React Native assistant running GGUF models on-device; Hugging Face Hub browse/download incl. gated models with token. MEASURED: https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/README.md (site pocketpal.dev, MIT).
- Both are mobile apps, not Windows desktop. Desktop applicability of their layout is NOT_VERIFIED; their information architecture is what transfers.

## 2. How each presents the catalogue
### ToolNeuron (MEASURED: ModelStoreScreen.kt, ModelCard.kt, HfExplorerScreen.kt)
- Model Store is its own screen (TopAppBar "Model Store") with two SecondaryTabs: **Store | Installed**. Entry point for v3 navigation is NOT_VERIFIED from source (the v2 fork README documents drawer menu → Model Store; https://github.com/kibotu/ToolNeuron).
- Store app bar: back, refresh, search (toggles a SearchAppBar), downloads button with a dot badge when activeDownloadCount > 0. Refreshing blurs content at 20dp (spinner state affordance).
- Store tab lists curated catalog cards: type badge (LLM/TTS/STT/IMAGE/SDXL/UPSCALE/EMBED), name, quantisation chip, up to 2 tags, size (formatBytes). Installing states: installed → check icon; active → progress button that cancels; failed → Retry button; else → Download button; extracting shows spinner + file name.
- Download states are an explicit machine: QUEUED → CONNECTING → DOWNLOADING → FAILED (plus extracting).
- HF Explorer is a full-screen, search-first page: 2-column grid; top search bar; sort row; landing shows search history and trending when query is blank; collapsible "advanced" filter panel; RangeSlider for numeric ranges; filters imported as HfFilters/HfFilterTaxonomy/GatedFilter/HfSort; it tracks existing repo paths so already-added repos are recognised. (MEASURED: HfExplorerScreen.kt)
- Repo detail screen: stat row (Downloads, Likes, "GGUF total", Updated), gated badge, "Add repository" action, GatedNotice, GGUF metadata card (context length etc.), card-data view (licence, base model, languages, tags), file filter by bucket, "Files · N" with total size, "Model card" rendered from README (loading/error states). (MEASURED: HfRepoDetailScreen.kt, HfModels.kt)
- No device-RAM "fit" verdict was found in ToolNeuron's model store/HF explorer code; a deviceInfo object is passed to the store (purpose NOT_VERIFIED).

### PocketPal AI (MEASURED: ModelsScreen.tsx and components)
- Models is a drawer-menu page (README: Menu ☰ → Models), not Settings. Models are grouped by type via ModelAccordion; header has EnhancedSearchBar and a FAB group (+ add).
- "Add from Hugging Face" opens **HFModelSearch, a bottom-sheet modal** with two stacked views: SearchView → DetailsView (progressive disclosure).
- SearchView: 500 ms debounced search, infinite scroll (onEndReached + debounce), rows show author + title, Vision badge, lastModified (timeAgo), downloads, likes, and a gated indicator badge; explicit empty states for loading / error / no results; auth error offers "disable HF token and retry".
- Filters: EnhancedSearchBar exposes Author and Sort (relevance/downloads/last modified/likes) as chip-style dropdown buttons that open small sheets; non-default filters highlight active.
- DetailsView: header (author, Vision chip, MTP capability badge probed from GGUF bytes and silently omitted if unknown, "🔥" when trendingScore > 20, downloads/likes, lastModified) then a list of **ModelFileCard rows, one per quantisation file**.
- ModelFileCard (per-quant): "Add to my list" bookmark vs direct Download; already-bookmarked and downloaded states; inline progress/cancel; warning chips for **storage** (canFitInStorage), **memory** (useMemoryCheck), multimodal projector, and **legacy quantisation**. MemoryRequirement shows "Estimated memory: ~2.5 GB" (tappable tooltip). (MEASURED: ModelFileCard.tsx, MemoryRequirement.tsx)
- Installed model card shows memory warning + periodic storage check (10 s) + file integrity check on downloaded files (checkModelFileIntegrity), plus download/load/delete/settings actions. (MEASURED: ModelCard.tsx)
- Download UI: shared DownloadProgressCard — model name (incl. quant, e.g. "Llama-3.2-1B-Instruct (Q4_K_M)"), size, 0–100 bar, "358 MB · 0.6 MB/s", "4 min left", inline Stop. (MEASURED: DownloadProgressCard.tsx)
- Errors: DownloadErrorDialog types failures (token disabled, token present but unauthorized, no token, forbidden/server, not enough storage) with tailored actions: View on Hugging Face, Go to Settings (token), Enable & retry, Try again; snackbar for load/search errors. (MEASURED: DownloadErrorDialog.tsx, ModelsScreen.tsx)

## 3. Hugging Face specifics
- ToolNeuron: generic HF model search (not GGUF-only) with taxonomy catalog from live tags — pipeline tags, libraries, licenses, languages, regions, other — plus params, quant, gated, author, dataset, sort; HF Explorer README shows library=gguf helper; repo detail splits .gguf files, mmproj files, computes total GGUF bytes; gated repos get a notice explaining account + licence acceptance; licence/base model/languages come from cardData. (MEASURED: HfModels.kt, HuggingFaceExplorer.kt, README, release notes)
- PocketPal: search GGUF repos, pick quantisation that fits memory/storage, download now or bookmark; gated models via HF token set in Settings → Set Token; token can be toggled off, and search errors tell the user; per-file card warns on legacy quant; gated badge in results. (MEASURED: README, SearchView.tsx, EnhancedSearchBar.tsx, DownloadErrorDialog.tsx)

## 4. Cleanest pattern for a large catalogue without crowding the main surface
- Two-level separation: catalogue gets its own screen/section with **Store | Installed** tabs (ToolNeuron), reached from Settings/navigation, never rendered on the primary working face.
- Search-first within the Store: blank query = history + trending; typing = debounced results grid; filters collapse behind an "advanced" toggle or small filter sheets; sort visible as one control (ToolNeuron + PocketPal).
- Progressive disclosure on three axes: (1) repo list → repo detail card → file list; (2) model type accordions on installed models (PocketPal); (3) download detail only while active, surfaced via a downloads icon badge (ToolNeuron).
- One reusable download progress row everywhere (PocketPal DownloadProgressCard).

## 5. Recommendations for Cipher (7 decisions)
1. **Put the browser in Settings as a full-page section with sub-tabs: STORE | INSTALLED** (each with its own HF and ModelScope source switch). Reason: removes catalogue clutter from 01 LOCAL while preserving the 01 LOCAL / 02 CLOUD face and neon theme untouched. Source: ToolNeuron ModelStoreScreen (SecondaryTabRow Store/Installed).
2. **Search-first store page**: blank = recent searches + trending; typing triggers debounced search; filters sit behind a collapsible "advanced" panel (pipeline/library, params, quant, licence, gated, author) with sort chips beside the bar. Reason: large HF/ModelScope catalogues stay one bar wide. Source: ToolNeuron HfExplorerScreen; PocketPal EnhancedSearchBar.
3. **Result row → repo detail before committing to a file.** Detail shows stats (downloads/likes/updated/size), gated notice, GGUF metadata, licence/base model/languages, a filterable file list with sizes, and the rendered model card. Reason: progressive disclosure; avoids dumping 30 quant files per repo into the list. Source: ToolNeuron HfRepoDetailScreen; PocketPal DetailsView.
4. **Each quant file row carries fit verdicts, not just bytes**: storage OK/insufficient, memory estimate ("~2.2 GB") vs machine RAM, legacy-quant warning; warn/disable the Download button rather than hide the row. Reason: prevents failed loads after a multi-GB download. Source: PocketPal ModelFileCard + MemoryRequirement + useMemoryCheck/useStorageCheck.
5. **Separate "add to list (bookmark)" from "download"**, and make state unmistakable: available → Download; queued/downloading → progress + Cancel; failed → Retry; downloaded → check + Load/Delete; active model highlighted. Reason: installed vs available is the core distinction users need. Source: PocketPal ModelFileCard bookmark; ToolNeuron CatalogModelCard icon states.
6. **Download feedback: one progress card per active download** (model + quant, size, MB and speed, ETA, Stop), a downloads button with a count/dot badge in the page header, and **typed error dialogs** (token missing/disabled/unauthorised, forbidden, disk space, generic) whose actions are "open source page", "go to token settings", "enable token and retry". Reason: actionable failures instead of a toast. Source: PocketPal DownloadProgressCard + DownloadErrorDialog; ToolNeuron download state machine.
7. **Make certification a first-class state in the INSTALLED tab**: every freshly installed model appears as UNCERTIFIED with a "Run 4-probe battery" action, and only shows CERTIFIED after the battery passes; add an integrity/hash check on load like PocketPal's checkModelFileIntegrity. Reason: aligns the rebuilt browser with Cipher's existing rule that installed ≠ ready, and gives the battery a visible home. Source: PocketPal ModelCard integrity check; ToolNeuron installed-vs-downloaded split; Cipher rule (given). Implementation in Cipher is NOT_VERIFIED here.
- Reuse note: the existing `/modelscope` search/show/install path and the HF first-run bootstrap path can back the STORE tab adapters unchanged; both catalogues differ only in source adapter and filter vocabulary. NOT_VERIFIED against Cipher code in this lane.

## Sources opened
- https://raw.githubusercontent.com/Siddhesh2377/ToolNeuron/re-write/README.md
- https://github.com/Siddhesh2377/ToolNeuron
- https://github.com/Siddhesh2377/ToolNeuron/releases/tag/v3.0
- https://tool-neuron.vercel.app/
- https://raw.githubusercontent.com/Siddhesh2377/ToolNeuron/re-write/app/src/main/java/com/dark/tool_neuron/ui/screens/model_store/ModelStoreScreen.kt
- https://raw.githubusercontent.com/Siddhesh2377/ToolNeuron/re-write/app/src/main/java/com/dark/tool_neuron/ui/screens/model_store/ModelCard.kt
- https://raw.githubusercontent.com/Siddhesh2377/ToolNeuron/re-write/app/src/main/java/com/dark/tool_neuron/ui/screens/hf_explorer/HfExplorerScreen.kt
- https://raw.githubusercontent.com/Siddhesh2377/ToolNeuron/re-write/app/src/main/java/com/dark/tool_neuron/ui/screens/hf_explorer/HfRepoDetailScreen.kt
- https://raw.githubusercontent.com/Siddhesh2377/ToolNeuron/re-write/app/src/main/java/com/dark/tool_neuron/repo/HuggingFaceExplorer.kt
- https://raw.githubusercontent.com/Siddhesh2377/ToolNeuron/re-write/app/src/main/java/com/dark/tool_neuron/repo/hf/HfModels.kt
- https://github.com/kibotu/ToolNeuron (v2 fork README, drawer → Model Store)
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/README.md
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/screens/ModelsScreen/ModelsScreen.tsx
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/screens/ModelsScreen/HFModelSearch/HFModelSearch.tsx
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/screens/ModelsScreen/HFModelSearch/SearchView/SearchView.tsx
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/screens/ModelsScreen/HFModelSearch/DetailsView/DetailsView.tsx
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/screens/ModelsScreen/HFModelSearch/DetailsView/ModelFileCard/ModelFileCard.tsx
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/screens/ModelsScreen/ModelCard/ModelCard.tsx
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/screens/ModelsScreen/ModelAccordion/ModelAccordion.tsx
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/components/EnhancedSearchBar/EnhancedSearchBar.tsx
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/components/MemoryRequirement/MemoryRequirement.tsx
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/components/DownloadProgressCard/DownloadProgressCard.tsx
- https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/main/src/components/DownloadErrorDialog/DownloadErrorDialog.tsx
