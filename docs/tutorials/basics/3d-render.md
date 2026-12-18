# What the 3D render shows

*Basics, 4 of 4.* How to move around a cell, and how to read what the 3D render tells you about it.

## What is drawn

A loaded cell is drawn as its **surface**, built from its Viking annotations, in the cell's color. Its
**annotations** are drawn on it as thin rings, one per annotation in its own section, in a contrasting
color (orange on a blue cell). The colored lines at the lower left are the **axes**: X red, Y green,
Z blue. Z is the section number times the section thickness, so it runs through the stack of sections.

## Move around

<figure markdown>
![Turning, zooming and a double click on the view cube](../img/clip-navigate.webp)
<figcaption>A left drag turns the cell, the wheel zooms toward the pointer, a double click on a corner of
the view cube looks from between three faces, and <kbd>m</kbd> resets the view.</figcaption>
</figure>

| To | Do this |
|---|---|
| Turn the cell | Left-drag |
| Zoom | Mouse wheel (it zooms toward the pointer), or <kbd>z</kbd> / <kbd>Z</kbd> |
| Pan | Right-drag (two fingers on a trackpad) |
| Roll, pitch or yaw only | Shift, Ctrl or ⌘ (Alt on Windows) with a left-drag |
| Roll 15° | <kbd>q</kbd> / <kbd>e</kbd> (90° with Shift) |
| Reset the view | <kbd>m</kbd>, or **Reset view** in the toolbar |
| Look straight along an axis | **XY1**, **XY2**, **XZ1**, **XZ2**, **YZ1**, **YZ2** in the toolbar; **3D** goes back |
| Turn about the point under the pointer | <kbd>p</kbd> (again to stop), or **Pivot** in the toolbar |
| Full screen | <kbd>f</kbd> |

The **?** at the top right of the view lists these too.

## The view cube

The cube at the top right turns with the cell and shows which way you are looking. Its faces are named
for the axes (+Z is the top of the stack).

- **Double-click a face** to look straight down that axis. The first double click keeps the picture's
  roll; **a second double click on the same face squares it** up.
- **Double-click an edge** for the 45° view between its two faces, or **a corner** for the view between
  three.
- **Drag the cube** to turn the view. The **house** that appears at its top left on hover is Reset view.
- A single click on the cube does nothing, so a click meant for the render never turns the view.

The **View cube** box in the toolbar hides it, and **Axes** the axes.

## What is drawn where: keys 1 to 5

The number keys switch what every loaded cell shows, all at once:

| Key | Shows |
|---|---|
| <kbd>1</kbd> | the skeleton |
| <kbd>2</kbd> | the skeleton and the annotations |
| <kbd>3</kbd> | the surface, the annotations and the skeleton |
| <kbd>4</kbd> | the surface and the annotations |
| <kbd>5</kbd> | the surface |

Each press can be undone (**Undo**, or ⌘Z / Ctrl+Z). For one cell only, use the sections of its row
in the cell list.

## The readout: what the pointer is on

Move the pointer over a cell and the line at the top left names the annotation nearest to it:

![The readout naming Location 39492 of c1178](../img/basics-readout-hover.webp)

`Inferior Monkey c1178 µm 90.26, 151.37, 96.66 | Viking 12039 20169 1074 16 | Location ID 39492 (Inferior Monkey) | shift 0.11 µm`

- **c1178** and its volume: which cell.
- **µm**: the point's position in micrometers.
- **Viking X Y Z downsample**: where Viking has it. Click it to copy, then use Viking's **Goto Location**.
- **Location ID**: the annotation's ID in Viking. Click it to copy, for Viking's **Goto Location ID**.
- **shift**: how far Viking's current registration moves the annotation from where it is stored.

With the pointer over the view you can also press <kbd>c</kbd> to copy the Viking position, or <kbd>i</kbd>
to copy the Location ID, without clicking. To go somewhere, right-click either field and type or paste a
Viking position or a Location ID: Enter flies the view there.

## The status line and the render queue

The line at the top of the view says what the app is doing and what it last did. While cells load or
build, a list under it shows each task with its own progress bar (fetching annotations, building,
downloading, drawing) and the whole queue's progress, with **Stop** to cancel. When everything is done the
line fades to *ready*. Press **▾** at its left to read the last 50 messages, with their times.

**Next level:** [Choose an annotation](../intermediate/select-annotation.md).

<small>Walked through on release 2.199.0, 2026-12-18.</small>
