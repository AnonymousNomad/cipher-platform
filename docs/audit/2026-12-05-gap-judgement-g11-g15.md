# The G11-G15 judgement against the built product

Date: 2026-12-05. Actor: minimax.
Scope: the FIVE gaps G11 to G15 of §docs/research/2026-12-05-competitor-refresh.md§.
Status: JUDGED. Two of the five changed status; three are unchanged. No test was run for
this judgement - it is a reading of source and of contracts that already exist.

## 0. The identifier collision, found while judging

Two registers in this repository use the SAME identifiers for DIFFERENT gaps.

| id | §docs/research/2026-12-01-harness-and-ide-research/ide-landscape-and-gap-register.md§ | §docs/research/2026-12-05-competitor-refresh.md§ |
|---|---|---|
| G11 | installability | per-resource permission rule language |
| G12 | cloud surface on our harness | undo for an agent write |
| G13 | per-turn TTFT / tok/s / token ledger | parallel agent threads |
| G14 | sovereignty / egress proof | summary-seeded thread |
| G15 | does not exist | diff review before commit |

§docs/design/2026-12-02-sovereign-harness-design-brief.md§ maps phases with the OLD numbering
("6 - full acceptance | G4, G7, G11"), while §docs/plan/2026-12-05-finish-line.md§ asks to
"judge G11 to G15" - a range that only exists in the NEW register.

THIS JUDGEMENT IS OF THE NEW REGISTER: it is the one with a G15, and the one whose own
sequencing rule reads "Close G2 before G11 to G15 | Every one of G11 to G15 is a surface on top
of a write path the IDE does not have". A reader following the design brief's phase table would
judge the wrong gaps. The old register is NOT renumbered: its ids are referenced by the brief
and by its own JSON. Every future reference must name the register.

## 1. The five verdicts

### G11 - per-resource permission rule language - OPEN, unchanged, now MEASURED

Measured: a search of §src/authority.mjs§ for §rule|pattern|regex|allowlist|denylist|per-command§
returns ZERO matches. The authority model is class-based: §authority.decide(name, ...)§ with
§cap.class§. The register's claim stands, and it is now a measured absence rather than an
assertion. Closes when an operator can write an allow/deny/ask rule for one command shape and a
test proves a matching and a non-matching command are treated differently.

### G12 - undo for an agent write - CHANGED: PARTIALLY CLOSED

The register says "Cipher's write path is stricter than both on integrity ... but there is no
user-facing undo". The mechanism EXISTS and is proven: §src/harness/write-path.mjs§ exports
§restore({ receipt, approval })§, which reads the checkpoint, writes the PRIOR bytes back and
returns the measured §after§ hash, and §tests/phase4-own-computer-contract.test.mjs§ asserts the
restore returns the before hash. The register's "no user-facing undo" is still TRUE - there is no
surface. What changed is that the gap is now a SURFACE gap and not a mechanism gap, which is a
smaller and cheaper thing to close than the register implies.

### G13 - parallel agent threads - OPEN, unchanged, NOT MEASURED this turn

The register's statement stands: Cipher has seats and delegation with lineage, Covert has none.
This turn did NOT inspect whether two threads can run concurrently on one project with separate
context windows and separate receipts, so nothing is claimed beyond the register's own text.

### G14 - summary-seeded thread - OPEN, unchanged, NOT MEASURED this turn

A case-insensitive search for §summar§ under §src/§ matches 25 files. That is NOT evidence of a
summary-seeded thread - most matches are comments and unrelated copy - and none of them was
inspected. The verdict is the register's, not a new measurement.

### G15 - diff review before commit - CHANGED: PARTIAL EVIDENCE OF PRESENTATION

§.diff§, §.diff .h§, §.diff .del§ and §.diff .add§ styles exist in
§src/ui/desktop/design-work-ui.css§ and §src/ui/nextgen/work-ui.html§, so diff PRESENTATION is
styled in two surfaces. Whether a component renders them and offers accept or reject before a
commit was NOT established. §src/ui/constellation/cipher-shell.js:89§ states "Git diff, status,
commit and restore carry separate approval needs" - that is copy, not a measured review surface.
The register's note "our IDE cannot write at all yet (G2)" is now STALE: the harness write path
was bound on 2026-12-05.

## 2. The reachability question the G2 closure leaves open

The seam binding demands §approval.by§ on the mission. Two different approval mechanisms exist
in the product, and this turn did NOT establish which one supplies it:

- the kernel's mission-level approval (§policyVerdict§, §invokeTool(toolId, args, { approval })§);
- the server's pending record (§GET /api/pending§, §POST /api/pending/decide§,
  §POST /api/pending/execute§, which runs the capability "from the PENDING RECORD").

Until that is established the honest statement is: the binding is real and proven against a
real-filesystem bus, and NO PRODUCT ROUTE WAS SHOWN TO REACH IT WITH AN APPROVAL.

## 3. What this judgement does not establish

- No test was run for it, and no code was changed by it.
- G13 and G14 were not inspected; their verdicts are the register's own.
- The G15 diff styles were seen in CSS and HTML; no renderer was read.
- No gap was closed by this document. It changes what two of the five gaps COST, not whether
  they exist.
