---
name: Loom Shed display
description: User-defined machine layout and visible beam color requirements
---

Loom Shed should show 3D-style machine rows/lines that the user creates to suit
their shed, rather than a fixed full 3D factory scene. The user clarified that
machines facing one another form one Row, not a single one-way machine line.
The beam's color must be visible.
Each Row must let the user choose Horizontal or Vertical direction and separate
Side A / Side B machine counts, with an aisle between the facing machines.
One beam can contain multiple warp colors. Each color has its own yarn and Ends;
show color bands on both the beam and its threads in proportion to those Ends.
Existing single-color beams have unknown Ends; do not invent a count when upgrading them.
Inside each machine card, align the beam illustration toward the aisle on
both Side A and Side B; the user explicitly corrected a one-sided alignment.
The user wants status and Machine History buttons instead of machine reorder
arrows. History contents are deferred until the user specifies them.
Use the user's compact reference: machine number, yarn color chip and yarn name
in one top line; small value boxes beside the illustration for available warp
metres, RPM and D.A. Pick. Do not show the redundant "Beam Yarn" heading.
Keep the illustration aligned toward the aisle and mirror the detail area on
the opposing side. Order-based calculation and the meaning/source of D.A. Pick
are deferred; preserve entered values and show unknown values as unassigned.
RPM is entered directly by the user on the machine card, not supplied by an
order calculation or live machine connection.

A machine can weave two or three pannas, each 62 inches wide. The user's "62"
in this context means inches per panna, not a machine number.

**Why:** The user explicitly clarified "62 इंच के 2–3 पने".

**How to apply:** Distinguish panna count from individual fabric width; do not
interpret 62 as the machine's identity or invent production rules from it.
Show two or three beams within one machine drawing and enlarge that machine's
card accordingly, rather than creating separate machine cards for its pannas.

**Why:** The user wants to identify a multi-panna machine visually by its larger
card and two or three visible beams.

Warp suggestions must show Denier / Filament / TPM — Yarn Name from Yarn Library.
Select the existing library yarn and copy its details; never require users to
type those specifications again in Loom Shed.
Do not invalidate older saved beams that lack these specifications or require
them just to update unrelated machine settings.

**Why:** The user corrected the separate-entry approach: this information is
already entered in Yarn Library and must appear in suggestions without re-entry.

**How to apply:** Use library records, not name-only suggestions. Keep unknown
library details unknown and preserve historical beam records.

**Why:** After correcting the moved machine, the user provided a compact card
reference and said it was an idea, with the final UI styling left to us.
They will specify order-based calculation later.

**How to apply:** Keep this as a display arrangement until they provide that
workflow; an unassigned length must not appear as a calculated zero.

The top-level creation control is "Create Factory". Each new factory starts
machine numbering at M1; numbers are unique within that factory, not across
all factories. Existing machine numbers must not be reset or renumbered.

**Why:** The user replaced the previous department terminology with factories
and explicitly requested that each factory can start its machines from 1.

**How to apply:** Keep the separate Add line control inside a factory.
Additional lines continue that factory's numbering; they do not reset to M1.
Facing lines belong beside the existing line in that factory's empty space,
not below it as another factory. Each internal line keeps its own aisle,
direction and Side A/Side B machines. Record identities remain distinct even
when separate factories both contain M1.

The business workflow tracks which designs can run on a machine, its warp beam
yarn and meters, RPM, party production completion, and stoppage reasons. Machine
stoppages must be reflected in the estimated completion time.

**Why:** The user clarified the row/line layout and specifically said,
"BEAM KA COLOR DIKHE YE DYAN RAKHNA".
They subsequently clarified, "AMNE SAME KI MICHIN HOTI HAI USE 1 ROW KAHETE HAI".
The user approved the Horizontal/Vertical and Side A/Side B layout.
The user accepted this layout and clarified that the threads coming out of each
machine must point toward the central aisle, with the beam on the outer side.
The user approved adding several warp colors to one beam, not separate beams.

**How to apply:** Preserve these requirements when Loom Shed is implemented;
do not substitute a generic machine status color for the beam's own color.
