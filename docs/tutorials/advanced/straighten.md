# Straighten a zigzag, and line annotations up on a guide

*Advanced, 2 of 5.* Where the skeleton zigzags from one annotation to the next, move the annotations onto a
smooth curve, a straight line or a guide you draw. Only this page's view changes: nothing is written to Viking.

## Pick the stretch

<div class="step" markdown>
![Nasal Monkey c8 seen from above, move mode on](../img/sg-zigzag.webp){ width="254" }

Choose an annotation of the stretch (a triple click on its ring) and press <kbd>g</kbd> for move mode.

1. The chosen annotation. Then **⬚ Box**, or <kbd>b</kbd>: the next drag picks.
</div>

<div class="step" markdown>
![The stretch picked, its rings pale yellow](../img/sg-picked.webp){ width="254" }

1. Drag over the stretch: every annotation inside joins, drawn pale yellow. It zigzags. ⌘-click adds or takes out one.
</div>

## Straighten

<div class="step" markdown>
![Straightened onto a smooth curve](../img/sg-curve.webp){ width="254" }

Press <kbd>s</kbd>. Each annotation moves in X and Y on its own section; Z never changes. The arrows show
how far. The status line says how many moved.
</div>

<div class="step" markdown>
![Target and Intensity](../img/sg-row.webp){ width="456" }

1. **Target**: **Smooth curve** keeps the dendrite's own bends.
2. **Intensity**: how far, 0 to 100 %.
</div>

<div class="step" markdown>
![Straight line](../img/sg-line.webp){ width="254" }

**Straight line**: the line through the two annotations just outside the stretch.
</div>

??? note "More"
    The annotations just outside the stretch, a picked branch point and an end at a tip stay put. A section drawn
    out of place: choose one of its annotations, **Its section**, then <kbd>s</kbd>.
    [User guide](../../user-guide.md#moving-an-annotation-by-hand).

## Draw a guide

<div class="step" markdown>
![Drawing an arrow: the first click placed, the pointer at the second](../img/sg-guide-draw.webp){ width="254" }

In move mode, press <kbd>g</kbd> again (or **↗ Guide**). Look along Z first: the view cube's **+Z**.

1. Click where the arrow starts.
2. Click where it points.
The status line says what to do next. <kbd>Esc</kbd> lets go.
</div>

<div class="step" markdown>
![The arrow drawn, the centers on it](../img/sg-guide.webp){ width="254" }

1. The centers on the arrow, and a handle at each point.
</div>

<div class="step" markdown>
![Arrow or Curve, and what lines up](../img/sg-guide-row.webp){ width="493" }

1. **Arrow | Curve**. A curve: click as often as you like, then <kbd>Enter</kbd>.
2. What lines up: **Centers**, **Facing edge**, **Left edge**, **Right edge**. **Draw again (g)** starts over.
</div>

<div class="step" markdown>
![Left edge on the arrow](../img/sg-edge.webp){ width="254" }

**Left edge**: each disc's left edge on the arrow, so the discs sit to its right. **Facing edge**: the edge
nearer the guide.
</div>

<div class="step" markdown>
![The head's handle dragged: the annotations follow](../img/sg-handle.webp){ width="254" }

1. Drag a handle: the annotations follow.
</div>

## Keep, or put back

| Key | |
|---|---|
| <kbd>Enter</kbd> | keep the moves; the guide goes |
| <kbd>Esc</kbd> | put them back; the guide goes |
| <kbd>Shift</kbd>+<kbd>Enter</kbd> | **Done**: leave move mode and draw the surface again |

??? note "More"
    A guide is drawn on the screen, so each click is placed on the plane through the middle of the picked
    annotations, facing you; each annotation then moves by the least that puts it on the guide as you saw it. An
    annotation whose section is seen edge-on is held. [User guide](../../user-guide.md#moving-an-annotation-by-hand).

**Next:** [Synapse analyses: distance, density and inputs](synapse-analyses.md)

<small>Walked through on release 2.205.0, 2026-12-18.</small>
