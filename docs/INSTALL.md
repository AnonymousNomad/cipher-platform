# Install Cipher Platform

Two ways to run Cipher: the **portable ZIP** (app, engine and Node in one archive, one script) or
**from source**.

## 1. The portable ZIP (Windows 10/11 x64)

Download `cipher-portable-<version>.zip`, extract it anywhere (for example `D:\Cipher`), and in
that folder run:

```bat
bootstrap.cmd --model-dir D:\CipherModels
```

`--model-dir` names a folder on a **non-C:** drive where the default model will be kept. If you
leave it out and exactly one non-C: drive has room, the bootstrap picks `<drive>:\CipherModels`
and says so.

What the bootstrap does, in order, and it stops at the first thing that is wrong:

1. **Engine** — checks the bundled Covert Engine runtime in `runtime\covert-engine\` against its own
   certification record (`covert-engine.exe` and `llama.dll` SHA-256).
2. **Model** — if the default model (`gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`, about
   5.3 GB) is not already in that folder, downloads it over HTTPS from its upstream repository and
   verifies its SHA-256 `f9dbbe3b…` before it is used. A partial download is resumed next time.
3. Writes `portable.state.json` next to itself.
4. Starts the daemon through `scripts\cipher-service.cmd` and waits until the engine is **READY**.
5. Prints the face URL: <http://127.0.0.1:8741/>.

Run `bootstrap.cmd` again for later starts — it is idempotent. Use `--port 8742` if 8741 is taken.

### What it refuses, by name

| Refusal | Meaning |
|---|---|
| `PORTABLE_MODEL_ON_C_DRIVE` | the model folder you named is on C:; name a non-C: drive |
| `PORTABLE_MODEL_DIR_REQUIRED` | no model folder was named and no single non-C: drive has room; pass `--model-dir` |
| `PORTABLE_MODEL_DISK_SPACE_INSUFFICIENT` | the named drive cannot hold the model plus 1 GiB; the message gives the numbers |
| `MODEL_HASH_MISMATCH` | the file is not the pinned artifact; it is kept as `.bad` and never served |
| `PORTABLE_ENGINE_HASH_MISMATCH` | the bundled engine bytes do not match the certification record |
| `PORTABLE_DAEMON_NOT_READY` | no `/health` after 300 s; read `cipher-service.log` in the Cipher home `state` folder |

### Requirements

- Windows 10/11 x64. A GPU driver that provides the Vulkan loader (`vulkan-1.dll`) is used when
  present; the loader is **not** bundled and no Vulkan SDK is needed. The artifact ships no CUDA.
- About 6 GB free on the drive that will hold the model. The artifact itself is about 90 MB and
  carries its own Node runtime (`runtime\node\node.exe`).
- Cipher's home directory is derived on first run: `E:\CipherHome` when drive E: is writable,
  otherwise `%LOCALAPPDATA%\Cipher`. Set `CIPHER_HOME` to any folder Cipher may own (not a
  profile root or a drive root). The bootstrap's `--home <dir>` sets it for the daemon.

### What the archive contains

The tracked repository tree, `runtime\covert-engine\` (the certified engine build and its
`CERTIFICATION.json`), `runtime\node\` (portable Node), `BUILD.json`, `PORTABLE-MANIFEST.json`
(the SHA-256 of every file in the archive) and `THIRD_PARTY_NOTICES.md`.

## 2. From source

```powershell
git clone https://github.com/AnonymousNomad/cipher-platform.git
cd cipher-platform
npm start          # Node.js 22.5 or newer; the daemon listens on http://127.0.0.1:8741
```

From source the repository ships **no engine binary and no weights**. Point the daemon at your own:

- engine: `COVERT_ENGINE_EXE`, `COVERT_ENGINE_LLAMA_DLL` (the certified build is the r8 runtime);
- model: `COVERT_ENGINE_MODEL` — see [ADD-A-MODEL.md](ADD-A-MODEL.md) for fetching a GGUF, verifying
  its hash, choosing placement and adding it to the roster.

## 3. The terminal client

```powershell
node src/tui/main.mjs           # from source
runtime\node\node.exe src\tui\main.mjs    # inside the extracted portable folder
```

See [TERMINAL.md](TERMINAL.md) for the commands.

## 4. ModelScope: find a model that fits this machine

Cipher ships no weights except the resident model the bootstrap obtains. Everything else can be
fetched on demand from [ModelScope](https://modelscope.cn) — anonymously, no account, no SDK.

- `/modelscope <query>` searches GGUF repositories.
- `/modelscope show <owner>/<repo>` lists files with sizes and the publisher's SHA-256.
- `/modelscope install <owner>/<repo> <quant> <E|L>` downloads and verifies one file per hash.

Read what it does **not** do:

- an installed model is registered **UNCERTIFIED** and cannot serve until it passes the
  certification battery; a model that has merely been downloaded is not a model Cipher will answer
  with;
- the **default resident (Gemma 4 E4B Heretic) is not on ModelScope** — ModelScope carries only the
  base Gemma 4 E4B-it builds; the heretic build comes from its Hugging Face upstream, which is where
  `bootstrap.cmd` fetches it;
- installing never downloads anything without your explicit command.

## 5. Advisor (Delegation Mode)

An optional second model that reviews the conversation at checkpoints. Off by default.

```
/advisor status
/advisor on                     # prints the notice: the whole conversation goes to the advisor model
/advisor when-asked | regular   # model-asked only, or the checkpoints
/advisor timeout 300            # seconds; a slower consultation is skipped and the turn continues
/advisor off
```

The main model is never switched. See `src/harness/delegation-settings.mjs` for the durable shape.

## 6. Settings: models, Advisor and cloud endpoints

Everything that is not the conversation lives in **Settings** - the SETTINGS button in the top bar
of both tabs, or `/desktop/settings.html`. The main face stays the instrument wall and the
transcript.

- **MODELS / STORE** - two catalogue sources behind one toggle: **ModelScope** and **Hugging Face**.
  Search, open a repository, read its licence and file list with the publisher's SHA-256 and a fit
  verdict, then install one file to E: or L:. An install is hash-verified and registered
  **UNCERTIFIED**; it cannot serve until it passes the certification battery.
- **MODELS / INSTALLED** - the roster tiers with their state and battery, and what else is on disk
  but not in the roster.
- **ADVISOR** - the Delegation Mode switch, review mode and consultation timeout.
- **CLOUD ENDPOINTS** - which provider slots exist, whether each key is present, and where to
  enable a slot.

## 7. Cloud models: give Cipher a key

Cipher never stores a key. A cloud slot reads its key from an environment variable **by name**, in
the environment that launches the daemon:

| Slot | Variable | Endpoint |
|---|---|---|
| MiniMax | `CIPHER_CLOUD_MINIMAX_KEY` | https://api.minimax.io/v1 |
| NVIDIA NIM | `CIPHER_CLOUD_NVIDIA_KEY` | https://integrate.api.nvidia.com/v1 |
| AMD Token Lab | `CIPHER_CLOUD_AMD_PLAN_KEY` | https://api.tokenlab.amd.com/v1 |

Set the variable in Windows' own Environment Variables dialog (Start, type "environment variables",
User variables) so the value never appears in a command line or your shell history, then start
Cipher again - a running daemon does not see a variable set after it started.

Then, in **02 CLOUD**: type the slot id, set a ceiling, press ENABLE, then DISCOVER. A slot with no
ceiling cannot be enabled, and an unknown slot is refused by name.

Any other OpenAI-compatible endpoint works through the same shape: point a slot's base URL at it
with `CIPHER_CLOUD_<SLOT>_BASE_URL` (for example
`CIPHER_CLOUD_NVIDIA_BASE_URL=https://api.openai.com/v1`) and that slot will discover and serve
that provider's models. The slot keeps its own display name, so name the override for what it
really points at.
