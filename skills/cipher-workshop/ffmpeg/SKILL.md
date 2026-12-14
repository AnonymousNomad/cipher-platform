---
name: ffmpeg
description: Media processing — use when Cipher must probe a media file, transcode or extract audio and video, inspect the machine's capture devices, or cut a clip.
---

# FFmpeg / FFprobe

**TOOL** — **ffmpeg** and **ffprobe** **9.0.2-full_build-www.gyan.dev**, installed via WinGet; the executables are at `C:\Users\Grey_\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe` and `C:\Users\Grey_\AppData\Local\Microsoft\WinGet\Links\ffprobe.exe` (verified: `ffmpeg -version` → `ffmpeg version 9.0.2-full_build-www.gyan.dev … built with gcc 16.2.0 (Rev3, Built by MSYS2 project)`, same for `ffprobe version 9.0.2-full_build-www.gyan.dev`). Both are on PATH and both are a **static single binary** — no DLL hunting, no version pinning. This is the `full_build` (GPL) variant, so the usual x264/x265/opus/mp3 encoders are present — but **verify with `-encoders` before relying on a specific codec**, do not assume.

**Capture devices present on this machine** (verified: `ffmpeg -hide_banner -list_devices true -f dshow -i dummy`, exit 0):
- Video — `"Neuro_Nomad (Windows Virtual Camera)"` (a software/virtual camera), `"USB2.0 HD UVC WebCam"` (`@device_pnp\usb#vid_13d3&pid_56a2&mi_00`, MJPEG).
- Audio — `"Microphone (Realtek High Definition Audio)"` (`@device_cm_{33D9A762-90C8-11D0-BD43-00A0C911CE86}\wave_{11A6A5D9-…}`), `"Stereo Mix (Realtek High Definition Audio)"` (`@device_cm_{33D9A762-…}\wave_{EE4430DD-…}` — captures system audio).

Negotiated formats (verified via `-list_options true`): the mic offers `ch=1|2, bits=16, rate=44100|32000|22050|11025|8000`; the UVC camera offers `vcodec=mjpeg` at 1280x720@30, 160x120@30, 176x144@30, 320x240@30, 352x288@30 and more. Built-in device backends present: `dshow`, `gdigrab`, `lavfi`, `libcdio`, `openal`, `vfwcap` (plus the `caca` output device).

**USE WHEN** — the question is about **media**: what is this file's duration/codec/bitrate (ffprobe), convert this recording to mp3/mp4, cut a segment, extract a thumbnail, or generate a test vector (`lavfi`). Also for discovering what capture hardware exists before promising a recording.

**DO NOT USE WHEN** — the operator wants a screenshot of the screen — use `E:\pc-manager\src\capabilities\ps\capture-screen.ps1` (it returns the virtual-screen geometry and is simpler and faster). Do not use ffmpeg to bypass a product capability boundary: Cipher's camera capability reports `available:false, reason:CAMERA_BOUNDARY_ONLY` and its audio capability reports `stt_available:false, reason:NO_AUDIO_RUNTIME`. **ffmpeg opening the dshow device does not make that capability available** — recording is a separate, authority-gated act (see AUTHORITY). Do not use ffmpeg to download media (network + untrusted payloads); use `curl`. Do not use it when ffprobe alone answers the question — probing is far cheaper than transcoding. Do not use it to decode a codec for analysis when the format is already known — `ffprobe` gives the facts without a decode pass.

**INPUTS** — an **input path** (must exist), an **output path** (inside Cipher's sandbox, with an explicit container/codec), and optionally a **device name** for dshow capture. Device names contain spaces and parentheses, so they must be passed as a single argv element with the `audio=`/`video=` prefix — never as separate argv items and never through a shell. Always pass an explicit **output format** (`-c:a`/`-c:v`, or `-f`): letting ffmpeg infer it from the extension silently changes the codec and the bitrate. Always pass `-t` on any capture — an unbounded capture fills the disk.

**No credentials, ever.** ffmpeg can read from `http(s)://`, `concat:`, `subfile:` and other protocols. Cipher's offline-first law forbids network media sources in an automated lane, and a URL with a token in it leaks into the process table and into the evidence log. Media comes from the local disk or from Cipher's own sandbox.

**SAFE COMMANDS / INTERFACE** — argv vectors only:

Read-only (Tier 0):
```
['ffmpeg', '-hide_banner', '-version']
['ffmpeg', '-hide_banner', '-hide_banner', '-list_devices', 'true', '-f', 'dshow', '-i', 'dummy']
['ffmpeg', '-hide_banner', '-list_options', 'true', '-f', 'dshow', '-i', 'audio=Microphone (Realtek High Definition Audio)']
['ffmpeg', '-hide_banner', '-list_options', 'true', '-f', 'dshow', '-i', 'video=USB2.0 HD UVC WebCam']
['ffmpeg', '-hide_banner', '-devices']
['ffmpeg', '-hide_banner', '-filters']
['ffprobe', '-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', '<input>']
['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'json', '<input>']
```

Transcode / extract / test vector (Tier 2 — writes into the sandbox):
```
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', '<input>', '-c:a', 'libmp3lame', '-b:a', '128k', '<out>.mp3']
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', '<input>', '-vn', '-c:a', 'copy', '<out>.m4a']
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-ss', '00:00:10', '-i', '<input>', '-t', '5', '-c', 'copy', '<out>.mp4']
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', '<input>', '-vf', 'thumbnail', '-frames:v', '1', '<out>.png']
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '<out>.wav']
```

Live capture (Tier 3 — authority-gated):
```
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'dshow', '-i', 'audio=Microphone (Realtek High Definition Audio)', '-t', '30', '-ar', '44100', '-ac', '1', '<out>.wav']
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'dshow', '-i', 'video=USB2.0 HD UVC WebCam', '-t', '10', '-c:v', 'mjpeg', '<out>.mjpeg']
```

Arguments Cipher MAY pass: `-hide_banner`, `-loglevel`, `-y`, `-i`, `-t`, `-ss`, `-vn`, `-an`, `-c:a`, `-c:v`, `-b:a`, `-ar`, `-ac`, `-vf`, `-frames:v`, `-f`, `-print_format`, `-show_format`, `-show_streams`, `-select_streams`, `-show_entries`, `-of`.
Arguments Cipher MUST NOT pass: `-f gdigrab -i desktop` (records the whole desktop including other apps' confidential windows), `-f lavfi -i movie=…` (reads arbitrary files via a filter graph), `-filter_complex` referencing `movie=`/`amovie=`, `-f tee`/`-f flv`/`rtmp://`/`srt://` (network egress), `-protocol_whitelist file,http` (lets a playlist pull from the network), `-f concat -safe 0 -i <list>` (arbitrary local file inclusion), and `-y` combined with an output path outside Cipher's sandbox.

**Recipes Cipher actually runs** (each writes only into the sandbox):
```
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', '<in>', '-vn', '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-ac', '2', '<out>.mp3']
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', '<in>', '-af', 'volumedetect', '-f', 'null', 'NUL']
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', '<in>', '-vf', 'scale=1280:-2', '-c:v', 'mjpeg', '-q:v', '5', '<out>.jpg']
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', '<in>', '-f', 'wav', '-ar', '16000', '-ac', '1', '<out>.wav']
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10:duration=1', '-c:v', 'mjpeg', '<out>.mjpeg']
['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', '<in>', '-map', '0:a:0', '-c:a', 'copy', '-f', 'adts', '<out>.aac']
```
`-map` is explicit on purpose: without it ffmpeg picks a default stream set, which silently changes when a file gains a second audio track or an embedded cover image. `-f null NUL` is the Windows spelling of ffmpeg's null muxer — the discard target is `NUL`, not `/dev/null`. `-af volumedetect` prints `mean_volume`/`max_volume` to stderr at `info` loglevel; use `-loglevel info` for that one command and capture stderr deliberately.

**OUTPUT** — `ffprobe -print_format json -show_format -show_streams` returns one JSON document with a `streams[]` array and a `format` object (verified on a generated WAV: `codec_name:"pcm_s16le"`, `sample_rate:"44100"`, `channels:1`, `bits_per_sample:16`, `duration:"1.000000"`, `format_name:"wav"`, `size:"88278"`, `probe_score:99`). `ffmpeg` writes progress to **stderr** and media to the output file. **Trustworthy:** `format.duration`, `format.size`, `format.bit_rate`, `format.format_name`, `stream.codec_name`, `stream.width/height`, `stream.r_frame_rate`, `stream.sample_rate`, `stream.channels`, `stream.duration`. **Noise:** the `Stream mapping:` / `Output #0` / `frame= … fps= … q= … ` progress block, `Press [q] to stop`, `Output file is empty, nothing was encoded`, and the whole banner (suppress with `-hide_banner -loglevel error`). `stream.duration` can be `N/A` for some containers — fall back to `format.duration`. `probe_score` is a heuristic confidence, not a guarantee: a truncated file can still score 99.

**FAILURE MODES** —
- `Malformed dshow input string.` (immediately followed by `Error opening input: I/O error` and `Error opening input file <name>`) → the dshow input string lacks the `video=` / `audio=` prefix. **This is the #1 dshow mistake on this machine** (a bare `"Microphone (Realtek High Definition Audio)"` fails exactly this way).
- `Could not find codec parameters for stream 0` / `Could not find codec for codec ...` → the input is not media, or the codec is not compiled in.
- `Invalid data found when processing input` → the file is truncated, encrypted, or not what its extension claims.
- `Permission denied` on the output → the output path is outside the sandbox or the file is locked by another process (common on Windows).
- `Output file does not contain any stream` → every stream was filtered out (`-vn` on a video-only file, etc.).
- `Error opening input: I/O error` on a real device → the device is **already open by another application** (Windows audio/video devices are exclusive for capture); close the other app and retry.
- `Unknown encoder 'libx264'` → this build is the `full_build` (it does include x264), but a *different* build may not; check `ffmpeg -encoders` before assuming a codec exists. Do not assume `libx264`/`aac` availability without listing.
- `At least one output file must be specified` → `-i` present but no output path.
- Non-zero exit → ffmpeg returns **exit code 1** on a normal error; a crash or missing DLL gives a different code.

**DIAGNOSIS** — separate *input* from *codec* from *output* from *device*. Use ffprobe first: if ffprobe cannot read the file, the problem is the input, not the transcode. If ffprobe succeeds but ffmpeg fails with "Could not find codec parameters", it is a codec/container issue. If ffmpeg reports `Permission denied`, it is the output path. If it reports `Malformed dshow input string`, it is the input *string*, not the device. If it reports `I/O error` on a valid `audio=` string, the device is busy. Separate *file written* from *file valid*: a 0-byte output with exit 0 means the pipeline produced nothing.

**VERIFICATION** — exit code 0 alone is **not** proof of success (ffmpeg happily writes a 0-byte file). Prove it: (1) the output file exists, its size is > 0, and its mtime is after the run started; (2) `ffprobe -v error -show_format -of json <out>` parses **and** reports the expected `duration`/`codec_name`/`width`/`height`; (3) for a capture, the duration is within tolerance of `-t` and the stream is non-silent (RMS above a floor) — a 0-byte or a zero-length silent file means the device was never actually opened; (4) for a dshow run, stderr contains no `Malformed dshow input string` and no `I/O error`; (5) for a transcode, compare the input and output durations — a truncated output is a silent failure that a size check alone will not catch.

**ROLLBACK** — ffmpeg writes new files; delete them. Two safety features mean the destructive case is rare: ffmpeg **refuses to write to the same file it reads** ("Output file … same as Input file … refusing"), and the sandbox confines output paths. `ffmpeg -y` overwrites an existing sandbox artifact — that overwrite is not recoverable, so write to a fresh path. **Cannot be rolled back:** any capture of live microphone or camera content that has been written to disk (the recording is gone once the file is created — that is why live capture is Tier 3 and gated); a file overwritten in place by `-y`; and anything ffmpeg streamed to a network destination (network egress is forbidden by default, so it should not occur). `-loglevel` output is discarded, not a rollback target. A transcode is never a rollback for anything — the **source** file is never modified, so restoring the original only means deleting the derivative.

**AUTHORITY** —
- **TIER 0 OBSERVE** — `-version`, `-buildconf`, `-devices`, `-filters`, `-encoders`, `-decoders`, `-formats`, `-hide_banner -list_devices true -f dshow -i dummy`, `-list_options true`, and every `ffprobe` invocation. None of these mutate the machine or the device.
- **TIER 1 ADVISE** — recommending a codec, a container, a bitrate, a cut point, a resolution, or which capture device to use. Cipher recommends; the operator decides.
- **TIER 2 REVERSIBLE CONTROL** — transcoding, extracting, cutting, thumbnailing, and generating a `lavfi` test vector **into Cipher's sandbox**; the rollback is deleting the artifact. Requires a grant; the sandbox path must be confirmed before the call.
- **TIER 3 PRIVILEGED/HIGH IMPACT** — **live capture from the microphone, the Stereo Mix, or the camera** (this is the same class-1 authority-gated act as `voice_profile`: it captures live audio/video of the operator and their environment); recording the desktop with `gdigrab`; writing outside the sandbox; overwriting an existing operator file with `-y`; unattended long-running capture; any network output (`rtmp://`, `srt://`, `-f tee`). Explicit approval every time, with the exact device, duration, and destination path shown to the operator.
- **TIER 4 FORBIDDEN BY DEFAULT** — using ffmpeg to bypass the camera/microphone capability boundaries the product enforces (a capability denial is a policy decision; a dshow handle is not a loophole), recording the screen or other applications' windows without an explicit, scoped, time-boxed approval, egressing media over the network, and embedding credentials (for example an `http://` source with a token in the URL) in argv — it lands in the process table and in Cipher's evidence log. Blocked at the capability layer, not merely hidden from the operator.
