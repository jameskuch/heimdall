# What the 3D render shows

*Basics, 4 of 4.* Move around a cell and read what the view tells you.

## What is drawn

<div class="step" markdown>
![c1178 up close](../img/r3-drawn.webp){ width="688" }

1. The **surface**, built from the annotations, in the cell's color.
2. An **annotation**: a ring in its own section.
</div>

## Move around

<figure markdown>
![Turning, zooming and a double click on the view cube](../img/clip-navigate.webp)
<figcaption>Drag to turn · wheel to zoom · <kbd>m</kbd> to reset.</figcaption>
</figure>

| Do | To |
|---|---|
| Left-drag | turn |
| Wheel | zoom toward the pointer |
| Right-drag | pan |
| <kbd>m</kbd> | reset the view |
| <kbd>p</kbd> | turn about the point under the pointer |
| <kbd>f</kbd> | full screen |

## The view cube

<div class="step" markdown>
![The view cube, on hover](../img/r3-cube.webp){ width="188" }

1. **Double-click** a face to look straight down it. An edge or corner gives the view between.
2. **House**: reset the view.
3. Arrows turn the view 90°.
4. Roll 90°.
</div>

## The toolbar

<div class="step" markdown>
![The 3D render's toolbar](../img/r3-toolbar.webp){ width="760" }

1. **Axes**.
2. **View cube**.
3. **Pivot**: turn about a chosen point.
4. **Orthographic**: no perspective.
5. **Undo** / **Redo**.
6. **Reset view**.
7. Straight-on views: **XY1** … **YZ2**; **3D** goes back.
</div>

## Keys 1 to 5: what every cell shows

<div class="steps-row" markdown>
<div class="step" markdown>
![Key 1](../img/r3-key1.webp){ width="660" }

Key <kbd>1</kbd>: skeleton.
</div>
<div class="step" markdown>
![Key 2](../img/r3-key2.webp){ width="660" }

Key <kbd>2</kbd>: skeleton and annotations.
</div>
<div class="step" markdown>
![Key 3](../img/r3-key3.webp){ width="660" }

Key <kbd>3</kbd>: surface, annotations and skeleton.
</div>
<div class="step" markdown>
![Key 4](../img/r3-key4.webp){ width="660" }

Key <kbd>4</kbd>: surface and annotations.
</div>
<div class="step" markdown>
![Key 5](../img/r3-key5.webp){ width="660" }

Key <kbd>5</kbd>: surface.
</div>
</div>

## The readout

<div class="step" markdown>
![The readout over Location 39493](../img/r3-readout.webp){ width="760" }

Point at the cell.

1. Cell, volume, position in µm.
2. **Viking X Y Z**: click to copy, for Viking's *Goto Location*. Key <kbd>c</kbd>.
3. **Location ID**: click to copy, for *Goto Location ID*. Key <kbd>i</kbd>.
4. How far registration moves it.
</div>

## The status line

<div class="step" markdown>
![The status line and its history](../img/r3-status.webp){ width="728" }

1. **▴** opens the last 50 messages, above the line.
2. What the app last did. Over the 3D view it sits at the bottom left, just above the toolbar, with the
   loading and building tasks above it.
</div>

## While cells load and build

<div class="step" markdown>
![The render queue: four cells loading](../img/r3-queue.webp){ width="432" }

1. Each cell's task, in its own color, with its own bar.
2. The whole queue's bar, what is left and how long.
3. What the 3D view is waiting on.
4. **Stop**, in red: stops every build and error map under way or waiting. Cells already drawn stay.
</div>

The list grows up from the status line, and goes when nothing is waiting.

## The hint

<div class="step" markdown>
![The 3D view's hint](../img/r3-hint.webp){ width="760" }

1. Every mouse move and key in one line.
2. **✕** folds it to **?**.
</div>

**Next level:** [Choose an annotation](../intermediate/select-annotation.md)

<small>Walked through on release 2.207.0, 2026-12-18.</small>
