# Q14 — What WSL2 costs beside a model server on 16 GB

**Answer: WSL2 is a real cost on this box, not a free Linux. The recommendation is to keep the model
server native on Windows and use WSL2 only for Linux-side tooling, with an explicit memory cap.**

## What the sources say — PRIOR-OPENED

| finding | source |
|---|---|
| WSL2 can claim up to **50% of total RAM** plus a swap file at 25%; `autoMemoryReclaim` is on by default | ceos3c.com — WSL2 performance optimization |
| `vmmemWSL` holds reclaimable Linux page cache that Windows cannot directly reclaim | dev.to — WSL2 high memory usage fix |
| Long-running workloads keep anonymous memory resident; host pressure is not relieved | github.com/microsoft/WSL/issues/41875 |
| WSL2 GPU passthrough CUDA context overhead can be **far above native Linux's ~1–2 GiB** | github.com/microsoft/WSL/issues/40401 |

## What that means on this machine

- **RAM.** 16 GB total, and the plan already measured only ~6.9 GB free while the orphan engine was
  running. A WSL2 guest that can claim half the machine competes directly with the model server,
  and `vmmemWSL` does not hand memory back when the host needs it.
- **VRAM.** The card is 6 GiB and the target model already needs most of it. A WSL2 CUDA context
  costing 1–2 GiB *above* native is the difference between "fits" and "does not fit" — and Q1 shows
  the placement is already tight.
- **Both engine lineages are built and certified on Windows.** r7 is a Windows binary; the own
  runtime's CUDA build recipe is a Windows batch file using MSVC 14.44 and Ninja. Moving the server
  into WSL2 means re-deriving the toolchain, the ggml build and the qualification — for a machine
  that is already the tightest constraint in the project.

## What to do

1. **Keep the engine and the model server native on Windows.** This is where both lineages are
   built, measured and certified.
2. **Use WSL2 only for Linux-side tooling that genuinely needs it**, and cap it: set a memory limit
   in `.wslconfig` rather than accepting the 50% default, and keep `autoMemoryReclaim` on.
3. **Treat the install as a system change.** It needs the owner's explicit word and a reboot.
4. **If WSL2 is ever asked to host the server, re-measure everything**: the placement envelope
   (Q1), the CUDA context cost, and the cutover benchmark in `decisions/D01-engine-trunk.md`.

## What not to do

- Do not assume "Linux is better for LLMs" applies here. The measured constraints are a 6 GiB
  Pascal card and 16 GB of RAM, and WSL2 takes from both.
- Do not install WSL2 without the owner's word. It is a system change with a reboot.
- Do not run the model server in WSL2 while a Windows-side session is live; the memory is not
  returned under pressure.

## Open issues

- No measurement of WSL2 on **this** box exists. Every figure above is from other machines.
- Whether any phase actually needs Linux is unestablished. If none does, WSL2 should not be
  installed at all.

## Dependencies

Q1 (VRAM budget), Phase 9 (environment).

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| WSL2 claims half the RAM | the model server is starved or the host swaps | cap it in `.wslconfig`; keep the server native |
| WSL2 CUDA context takes 1–2 GiB of a 6 GiB card | the placement that works today stops fitting | keep the engine native; measure before ever moving it |
| `vmmemWSL` holds page cache | host pressure is not relieved when the server needs RAM | `autoMemoryReclaim` on; cap the guest |
| an install reboot interrupts the owner's work | lost time, and a half-configured environment | the owner's explicit word, and a scheduled moment |
| WSL2 is installed "because it is the plan" | a cost with no benefit | install only if a phase proves it needs Linux |
