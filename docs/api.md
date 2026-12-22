# HTTP API

The service is self-documenting: `/docs` serves interactive OpenAPI docs and
`/openapi.json` the schema. This page is the summary.

Every route is a thin adapter over one `SbfsemService` method. No analysis or
geometry logic lives in the web layer.

`{source}` accepts a volume name or abbreviation.

## Volumes

| Method | Path | Returns |
|---|---|---|
| GET | `/api/health` | version, status, and the build queue (`builds`: workers, memory budget, running, queued; `gate_blocked` now, `machine_blocked` (heavy builds waiting for the machine to have their price free, 2.71.0) and `machine_free_mb` (the machine's `MemAvailable`, `null` off Linux), `by_kind` the queued and running jobs of each kind (`mesh`, `deviation`, `diff`), and `gate_waits`, `gate_wait_s`, `gate_wait_max_s` since the service started) |
| GET | `/api/build` | the running build, for a tab to notice a redeploy: `version`, `assets` (a stamp of the served JavaScript and CSS), `instance` (changes with every process start), `started_at`, and `meshlab` (whether this server can honor the MeshLab option). Answers without a sign-in, like `health` |
| GET | `/api/library/{kind}` | every shared entry of a library — `materials` or `gradients` — as saved by any user |
| PUT | `/api/library/{kind}/{name}` | create or replace a shared entry (a material's shading parameters, or a gradient's `stops`: `[[position, "#rrggbb"], …]`); validated, stamped with who saved it |
| DELETE | `/api/library/{kind}/{name}` | remove a shared entry |
| GET | `/api/volumes` | every volume the caller may open (see below): `name`, `display_name`, its capabilities, `viking_name`, `has_transforms` (whether the volume's current section transforms are read here, so its cells can be drawn where Viking draws them now; the viewer offers that switch, and the Position shift pairs that need it, only where it is true), `lab` (`Neitz`, `Marc`, as this server's volume table types it; null for the demo), `organization` and `organization_from` (since 2.51.0: who owns the volume as Viking's Identity Server names it, the organizational unit of its volume tree that holds the volume, `Jones Lab` for RC1 and RPC1, with `organization_from` `viking`; where no tree read by this server has listed the volume, `lab`, with `table`; the Neitz volumes' default correction stays keyed by `lab`), and what a load that names neither gets: `default_registration` (the current section transforms) and `default_correction` (`off` or `neighbor`; the web app's is `neighbor`, the residual field, on every volume since 2.42.0; `all` on the Neitz lab's volumes and `curvefit` on the others before), and `display_defaults`, the Display settings the viewer starts the volume with until they are set by hand on it (`{"flip_z": true}` for RC2, whose GCL lies on the +Z side of its INL; `false` elsewhere; since 2.124.0 also `ipl_flatten`, true where a site admin set how the volume is flattened), and `flatten` (since 2.124.0: how Flatten IPL lays the volume's IPL flat, `tilt` or `warp`, set by a site admin; null for warp, off until a person turns it on) and `ipl_tilt_deg` (since 2.124.0: the angle a tilt turns it, from its boundary markers, to 0.01°; null without markers), and `flatten_grid` (since 2.133.0: the grids a site admin put on its flattened IPL, `{"tilt": grid, "warp": grid}`, either left out, or null for none; a grid is drawn only while the volume is laid flat that way, see *A grid on the flattened IPL* below), and `note` (empty unless one was written), `retina` (since 2.117.0: where the volume sits in the retina, `{eccentricity_mm, quadrant, eye, source}`, or null when none is given; no volume has one built in, and a Reviewer or site admin sets it), and `placement` (since 2.89.0: where the viewer draws the volume in the world frame volumes share, for display only: `{t, r, s, anchor, method, note, matrix}`, a move `t` in µm, turns `r` in degrees about X, then Y, then Z (fixed axes), a scale `s` along the volume's own axes (negative mirrors) and the `anchor` in the volume's µm they are about, so a point `x` is drawn at `R·(S·(x − anchor)) + anchor + t`; `method` is `typed`; `matrix` the same as a 4×4 row-major affine; null for the volume's own frame; a webKnossos volume's too since 2.113.0), and `may_place` (since 2.92.0: whether the caller may place the volume, for their own view or for everyone: a site admin since 2.113.0, and `Review` or `Admin` on it in Viking too from 2.92.0 to 2.112.x; with no sign-in configured, everyone; the viewer shows the placing boxes only where it is true). Since 2.50.0 these are the values in force: a Reviewer on the volume or a site admin may change them for everyone (`PUT /api/volumes/{source}/settings`). Since 2.88.0, `kind` (`viking`, or `webknossos` for a volume from outside Viking, listed only to the accounts the server's sources file names for it and to the machine itself; anyone else gets 404 for it on every route) and `surface` (`annotations`: discs and outlines drawn in Viking; `segmentation` since 2.99.0: section outlines traced here from the source's segmentation, `source` in 2.88.0 to 2.98.x, when the surface was the source's own mesh whatever the technique; either way built by the technique asked for). A route only Viking can answer (links, annotators, Find, freshness of the annotations) answers 400 for such a volume, naming what it lacks. Since 2.118.0, `provides`: what the volume gives beside its cells' annotations, which the viewer shows only where given: `synapses`, `registration` (section transforms, correction, Position shift), `manual_moves` and `labels` (Find); all four on a Viking volume, none on a webKnossos one. Since 2.188.0, for a site admin who keeps their own placement of the volume (*Save for me only*, `PUT /api/volumes/{source}/private`): `placement`, `flatten`, `flatten_grid` and `display_defaults.ipl_flatten` are theirs, with `private_at` (when it was saved, UTC) and `published` (everyone's `{placement, flatten, flatten_grid}`); for everyone else, and for them on every other volume, both are null |
| GET | `/api/volumes/parameters` | every parameter of a volume the Settings tab's Volumes card shows (since 2.50.0), **open without a sign-in** like `/api/build`: `version`, `statuses`, and `parameters`, each with `key`, `label`, `type` (`text`, `integer`, `boolean`, `choice`, `choices` (a list of them, 2.118.0), `scale`, `sections`, `number`, `placement`), `unit`, `status` (`editable`: a Reviewer on the volume or a site admin may change it for everyone; `read-only`: a fact; `candidate`: a viewer setting each browser keeps today that could become a per-volume default), `source` (`volume table`, `Viking`, `server`, `measured`, `browser`), `choices`, `api` (where its value is read) and `meaning`. No volume's values and no person's name. `?format=csv` answers the same list as `text/csv`, one row per parameter (`sbfsem.service.volume_settings.PARAMETERS`) |
| GET | `/api/volumes/settings?limit=200` | each volume the caller may open (as `/api/volumes`), keyed by its API name: `values` (the defaults in force), `builtin` (before any change), `changed` (`{key: {value, by, at}}`, the ones set from the Volumes card), `editable` and `right` (what lets this caller change them: `Review`, `site admin`, `this machine`, `no sign-in`; `null`), and `inert` (a key that does nothing on the volume, and why: `default_registration` where its section transforms are not read here); `editable_keys` (`flip_z`, `default_correction`, `default_registration`, `note`, `placement`, `retina`, since 2.124.0 `flatten`, and since 2.133.0 `flatten_grid`), `note_max` (500), `kept`, `user`, and `history`: the last `limit` changes to those volumes, newest first, each `{at, user, user_id, right, volume, viking_name, key, old, new, builtin}`. Since 2.188.0 `values` is everyone's whoever asks, and `private` is the caller's own placement of the volume, `{values: {placement, flatten, flatten_grid}, at}`, or null |
| GET | `/api/render-speeds?limit=100` | the render speeds for each kind of cell (2.97.0): `kinds` (`[{id, label, help}]`: `discs`, `mixed`, `traced`, read from a cell's `n_disc_annotations` and `n_curve_annotations`), `tiers` (`[{id, label}]`: `fast`, `recommended`, `best`), `builtin` (`{tier: set}`, as the app ships them), `table` (`{kind: {tier: set}}`, in force), `changed` (`{kind: {tier: {by, at}}}`, the ones a site admin set), `kept`, `editable` and `right` (as for the volumes' settings, but a site admin only), and `history`: the last `limit` changes, newest first, each `{at, user, user_id, right, kind, tier, old, new, builtin}`. A set is the render options a speed writes over the app's defaults |
| PUT | `/api/render-speeds/{kind}/{tier}` | set one speed for every cell of one kind, for everyone: `{"set": {"method": "poisson", "poisson_weight": 32, ...}}`, or `{"set": null}` for the shipped one. A site admin's (403 otherwise); `application/json` only. Only options that make the surface (no `clip_ipl`, `keep_above`, `color_by_strata`, …), each in the render panel's range, and a technique the app offers; anything else is a 400 that says which. Answers as `GET` does plus `change`, the log entry written (null for a set already in force). Kept in `SBFSEM_VOLUME_SETTINGS_DIR`: `speed-table.json` and `speed-table-audit.jsonl` |
| PUT | `/api/volumes/{source}/settings` | change a volume's defaults for everyone: `{"changes": {"flip_z": true, "default_correction": "off", "default_registration": false, "note": "…", "placement": {"t": [120, 0, 0], "r": [0, 0, 30], "s": [1, 1, 1.4], "anchor": [50, 50, 0]}, "retina": {"eccentricity_mm": 1.25, "quadrant": "inferior", "eye": "right", "source": "Lab notebook"}}}`, `null` puts the built-in value back. A retina position (since 2.117.0) takes `eccentricity_mm` from 0 to 30 or null, `quadrant` (`superior`, `inferior`, `nasal`, `temporal`, the four between them, `fovea`, `visual streak`, or empty), `eye` (`left`, `right` or empty) and `source` (one line, at most 300 characters); every part empty keeps none, and anything else is a 400. A Reviewer sets it, like the note. Once set it is written into the volume's exports: the SWC header's `# RETINA` line, the cell JSON's `retina`, the notes of the mesh and wireframe files, and the About sheet of the analysis workbooks. A placement's parts each default to the identity's; a move or anchor past ±1,000,000 µm, a turn past ±360°, a scale under 0.001 or over 1,000 in size, or an unknown key is a 400, a `matrix` sent in is not read (it is always made from the parts), and the identity is kept as null. Needs `Review` (or `Admin`/`Administrator`) on the volume in the caller's Viking permissions, or a site admin as for the admin routes below; anyone else 403. `placement` is a site admin's alone since 2.113.0, and so is `flatten` since 2.124.0 (`"tilt"`, `"warp"`, or null; a 400 for a volume with no IPL boundary markers), and `flatten_grid` since 2.133.0 (`{"tilt": grid, "warp": grid}`, either left out, or null; a grid as under *A grid on the flattened IPL* below, an all-zero one kept as none; a grid that would bring the sheets within 10% of their flat distance, or turn them over, is a 400 naming the point, as is any on a volume with no IPL boundary markers): a change that names either from anyone else is a 403 and changes nothing, the other keys with it included. A volume from outside Viking (webKnossos) takes `placement`, `flatten` and `flatten_grid` only (since 2.113.0); any other key is a 404. Sent as `application/json` only (400 otherwise, as the admin routes); an unknown key or a value it does not take is a 400 that says which. Answers the volume's state as `GET /api/volumes/settings` does plus `changes`, the log entries written (none for a value already in force). Kept in `SBFSEM_VOLUME_SETTINGS_DIR`: `overrides.json` (only what differs from the built-in) and `audit.jsonl` (one line per change, appended). The new values reach `/api/volumes` (`default_correction`, `default_registration`, `display_defaults.flip_z`, `note`, `placement`) and every load that names no correction or registration; the library's own defaults stay MATLAB's |
| PUT | `/api/volumes/{source}/private` | since 2.188.0, a site admin's alone (as `placement` for everyone; anyone else 403, and a request with no sign-in name 403): keep a volume's placement for the caller alone, Settings → Volume alignment's *Save for me only*: `{"values": {"placement": {…}, "flatten": "tilt", "flatten_grid": {…}}}`, a key left out taking everyone's value, each checked as for everyone (400 naming what is wrong; any other key 400). From then on every answer to that person and every job they start draws the volume with it: `/api/volumes`, the flattened surfaces and skeletons, and the exports; a job is shared only with requests that see the same. Everyone else gets everyone's. A site admin who stops being one gets everyone's again; theirs waits unused. Kept in `SBFSEM_VOLUME_SETTINGS_DIR`'s `private.json` (per person, case-folded sign-in name), not in `audit.jsonl`: only what everyone sees is history. `application/json` only. Answers the volume's state as `GET /api/volumes/settings` does, with `private`. A `PUT .../settings` that changes `placement`, `flatten` or `flatten_grid` drops the caller's own placement of the volume (*Publish for everyone*), and says so in `private_cleared` |
| DELETE | `/api/volumes/{source}/private` | since 2.188.0: drop the caller's own placement of the volume (*Back to everyone's*); `{cleared}` with the volume's state |
| GET | `/api/volumes/{source}` | one volume's scale and capabilities |
| GET | `/api/volumes/{source}/facts` | what Viking says of a volume beyond `/api/volumes/{source}` (since 2.45.0, for the Settings tab's Volumes card): `scale_nm` (nm/pixel X, Y, nm/section Z) as a load reads it and `scale_from` (`viking`, its OData `Scale`; `stored`, the volume's override (Nasal); `fallback`, Viking did not answer), and the damaged sections the set its section correction uses lists (`volume_name`, `stos_group`, `built_utc`, `damaged_listed`, `damaged_z`, and `damaged_note` saying why when none are listed). The scale is cached on disk once read, the sets for ten minutes |
| GET | `/api/volumes/{source}/extent` | the box around every annotation in a Viking volume (since 2.147.0, Volume alignment's *Bounds*): `min_um` and `max_um` (X, Y, Z in the volume's µm, from the stored positions, `positions: "stored"`; Z the section number times its thickness) and `n_annotations`. One OData aggregate over `Locations`, asked every time (0.2 to 0.4 s). 404 for a volume from outside Viking or one with no annotations |
| GET | `/api/volumes/{source}/labels?full=` | every label in the volume (2.118.0; Find with nothing typed): `labels`, each `label` (trimmed; a different case is a different label), `structures`, `cells` (structures with no parent) and `types` (`[[type name, count], …]`, most first), sorted by label ignoring case; `n_structures` (structures with a label, blank ones included); `read` (`full`, `changes`, or `kept` when Viking did not answer and the list kept is served), `why` a whole read (`first`, `asked`, `count`: the labeled structures' count differed from the list's, so one was deleted), `rows_read`, `note`, and `checked_at`, `full_at` (POSIX seconds). Kept on the server in `<SBFSEM_CACHE_DIR>/labels/<volume>.json`: read whole the first time and with `full=true`, after that only the structures Viking says changed since the last read (`LastModified ge`, a minute of overlap), with a `$count` of the labeled structures. 400 for a webKnossos volume; 502 when Viking does not answer and nothing is kept |
| GET | `/api/volumes/{source}/search?label=&exact=` | structures matching a label, in ID order: `id`, `label` (trimmed), `type_id`, `type_name` (the volume's own `StructureTypes` name, read with the search; the library's name for the ID when Viking cannot answer) and `parent_id` (the structure a child structure, such as a synapse, belongs to; null for a cell) since 2.52.0, when `type_id` was always null; `exact=false` matches anywhere in the label and ignores case (Viking's `contains`); a label's `&`, `#`, `%`, `+` and `;` reach Viking's filter percent-encoded, so they match as written; asked of Viking every time (kept for an hour until 2026-11-20) |
| GET | `/api/volumes/{source}/locations/{location_id}` | where one Viking annotation is: `{id, parent_id, structure_id, xyz_um, viking, radius_um, loaded}`. A loaded cell of the volume that holds it answers (from the copy named by `?copy=`, else the one loaded last; `loaded: true`, in that cell's micron frame), otherwise Viking is asked (`loaded: false`). 404 when neither knows it (offline, only the loaded cells can), 502 when Viking cannot be asked. Location IDs are numbered per volume |
| GET | `/api/viking/session` | who Viking says the caller is, the volumes it shared with them, and the ones it shared that this tool cannot render; reports `enabled: false` when Viking sign-in is off |
| POST | `/api/volumes/{source}/resolve-structures` | parse a structure specification (`{"text": "..."}` — IDs, ranges, and label terms in the Viking export portal's grammar) and resolve the labels to IDs |
| GET | `/api/neurons/{source}/{id}/mesh-job?…` | start (or join) a background build of exactly what the mesh endpoint would return, with the same query parameters; answers `{job_id, status}`. A build is shared, and a finished one kept for ten minutes, only for the same copy of the cell: once the cell is loaded again (other registration settings, an update from Viking) the next request starts a new build. `page` (2.169.0, optional, `[A-Za-z0-9_-]`, at most 64): the asking page's own id; the request is that page's render of this cell (volume and ID), and the build the page asked for the cell before is let go of at once (stopped unless another request waits on it): one build per cell and page, the newest; with it, `order` (an integer, larger for a later request of the page): a request that arrives after a later one of the same cell, both in the air at once, takes nothing from it. The viewer sends it for the 3D render; Render compare and other clients do not |
| GET | `/api/neurons/{source}/{id}/grid-job?…` | have the server keep the whole-cell grid of the render these mesh parameters describe, building it in the background when it has none (move mode asks when it starts); a job of kind `grid` whose result is `{ready, built, seconds}`, `ready: false` with a `reason` for a technique that contours no whole-cell grid. A build of the cell's manually moved copy then contours again only the blocks the moves changed, on that grid |
| GET | `/api/mesh-jobs/{job_id}` | poll a job: `{status, waiting, progress, seconds, detail, kind, failed_stage, mesh, result}`. `?wait=1` holds the poll until a queued or running job ends (done, failed or cancelled) and answers then, or after `wait` seconds (at most 1; more is held to 1) with the job as it is: a client that sends the next such poll as soon as one answers hears of a finished job at once, at about one poll a second. The wait holds no thread on the server; the viewer sends it over HTTP/2 only (a waiting poll holds its connection, and over HTTP/1.1 a browser has six per server). Without `wait`, the poll answers at once, as before — `waiting` says what a queued job waits for (`worker`, `memory`, or since 2.71.0 `machine`: a build priced at 2,000 MB or more waits until the machine has its price, at most the budget, and 500 MB more free); `progress` is `{stage, done, total}` while it runs (`done`/`total` count blocks, pieces, tubes or outlines, null for a stage without a count; a comparison prefixes its stages with `mesh A:` / `mesh B:`); `kind` is `mesh`, `deviation`, `diff`, `grid`, `report` or (2.102.0) `load`, a cell read from a source outside Viking (`POST /api/neurons`); `mesh` is filled for a finished `mesh` job and `result` for the other kinds; `failed_stage` is the stage that was running when a job ended in `error`. A finished job is kept ten minutes; after that, or after a restart, the poll answers 404 and the request can simply be started again (the work is cached). A client whose `Accept` names `application/x-sbfsem-mesh` (the viewer) gets a finished mesh as binary, the same numbers in 55 to 60 % of the bytes (*A finished mesh as binary*, under Meshes); without it the reply is JSON, as it always was |
| DELETE | `/api/mesh-jobs/{job_id}` | let go of a job: it stops when the last request waiting on it lets go, a queued one at once and a running one at its next step (between a build's stages and blocks, in its build process too, MeshLab's solver child killed; between a measurement's blocks of points, 2.56.5), ending as `cancelled` with nothing cached. A build another job is waiting on for the same surface (a measurement of it, the same cell in another view) keeps going until nobody waits. Before 2.56.4 a running build or measurement ran to its end. `?page=` (2.169.0): let go of one of that page's holds on the job (a job a page asked for with `?page=`), and of nothing when it holds none, so a page's late or repeated cancel never takes another's hold. Answers `{cancelled}`, whether this stopped or cancelled it |
| DELETE | `/api/mesh-jobs?page=<id>` | a page's Stop (2.169.0): let go of every hold page `<id>` has on a queued or running job; each stops unless another request (another tab, another person, a request with no page) still waits on it. Answers `{stopped}`, how many were stopped or cancelled |
| POST | `/api/neurons/{source}/{id}/mesh-deviation-job` | body: one option set; start (or join) the measurement of that rendering against the cell's own annotations; answers `{job_id, status, kind: "deviation", weight_mb}` in milliseconds. The result (poll `result`) has no geometry: `mesh_id` and `n_vertices` name the mesh it is for (the one `mesh` returns, same ids), `vertex_um` is every vertex's distance to the nearest annotation in that mesh's vertex order, then `rim_xyz`, `rim_um`, `rim_stride`, `n_rims`, `scale_um` and `deviation` as for `mesh-deviation`, and `rim_ring` (2.82.0: for each displayed rim point, which annotation it is on, numbered as `annotations` lists them; one annotation's points are consecutive and run around it, so the viewer joins them into a line; empty from a server before it), and `vertex_radius_um` (2.130.0: the radius of each vertex's nearest annotation, a disc's or that of the circle with a traced outline's area, in the mesh's vertex order, for the error as a share of it; empty from a server before it), then how the error arises (all optional: absent, empty or null from a server or cache that predates them). `axial_um` is each vertex's gap along Z to its nearest annotation (the sideways part is `sqrt(vertex_um² - axial_um²)`); `rim_enclosed` is 1 for each displayed rim point the render encloses (the render is fatter than the annotation there) and 0 for each it does not (it stops short), in the order of `rim_um`; `bias` sums that up (`n`, `enclosed_share`, `enclosed_mean_um`, `outside_mean_um`, and `signed_mean_um`, positive when the render claims more than the annotations support). A surface has no side to the nearest annotation — a disc is flat — but it has one to the annotated solid (2.63.0: every annotation filled, half the gap between annotated sections thick above and below its plane): `vertex_signed_um` is each vertex's distance outside it, positive (too big), or minus its depth inside (too small), 0 for surface buried inside the render itself, in the mesh's vertex order; `rim_signed_um` is `rim_um` positive where the render encloses the rim point and negative where it does not; `signed_scale_um` is the 98th percentile of both as sizes; `signed` sums them up over the surface that is not buried: `tolerance_um` (= `surface.floor_um`), `too_big_share` and `too_small_share` (of that area, beyond the tolerance), `too_big_mean_um` and `too_small_mean_um` (null when none), `mean_signed_um`, and `hidden_share` (the buried share of all the area). `surface` is the error of the surface weighted by the area each vertex stands for (a third of its faces): `mean_um`, `quantiles` (the 0th to 100th percentile, 101 values), `hist` (`edges` 41 values reaching 1.5 `scale_um`, `area_share` of each of the 40 bins, `tail_share` beyond the last edge), `floor_um` (the error a perfect render still shows between sections: half the median gap between annotated sections), `area_um2` and `excess_um3` (area times error summed over the vertices). It describes the *painted* field: on a render whose vertices lie on the annotations (the tube pathways) it is lower than `deviation.surface_um`, which also samples the sides between them. `annotations` has one entry per annotation in every list, the discs first and then the closed-curve outlines in the order they are measured: `ids` (Location IDs, numbered per volume), `sections`, `kind` (0 disc, 1 outline), `xyz` (flat, µm: the disc's center or the outline's centroid), `radius` (µm: the disc's, or the outline's equivalent), `area_share` (the share of the surface whose nearest annotation this is), `surface_mean` / `surface_max` (the error over that surface), `rim_mean` / `rim_max` (the distances from its rim to the render) and `rim_enclosed_share` (null where none of its rim points was tested). `z_profile` is the error along the cell in bins of `step` (1 µm) from `z0`: `area`, `mean`, `p95`, `rim_mean` and `n_annotations` per bin. `spots` are the places that carry the most excess volume (up to 12, no two within 2 µm, largest first): `xyz` (a surface vertex), `section` and `annotation_id` of the annotation that accounts for most of it, `excess_um3`, `share` of all the excess, `mean` and `max` error. `signed_spots` (2.73.0) are the worst places by side past `signed.tolerance_um` (up to 12 a side, no two of a side within 2 µm, largest first): `side` (1 too big, read from the surface, each vertex's area times its distance past the tolerance; -1 too small, read from the rims, each rim point's stretch of rim times the slab, twice the tolerance, times its distance past it, so a process the render leaves out is found too), `xyz` (a surface vertex, or a rim point), `section`, `annotation_id`, `excess_um3`, `share` of both sides' excess together, `mean` and `max` (the distance, the tolerance included). `signed_sections` (2.76.0) is the same error section by section, one entry per list for each annotated `section` (ascending) with its `n_annotations`: a vertex counts on the section of its nearest annotation and a rim point on its own annotation's; `area` (µm², the surface that is not buried) with `too_big` (the mean distance past the tolerance over it, 0 within it) and `too_big_share`; `rim` (µm², the wall its rim points stand for) with `too_small` and `too_small_share`; `worst` (the farthest point: positive a vertex outside the solid, negative a rim point outside the render, 0 where neither) and `worst_xyz` (flat, µm: where it is, or the middle of the section's annotations); null from a server before it. The mesh is built first when no request has built it, as the job's own stages |
| POST | `/api/neurons/{source}/{id}/mesh-diff-job` | body `{a, b, samples, sign, both}`; the same for the signed difference of two renderings: `result` has `distance_um` for the vertices of mesh A (`mesh_id`, `n_vertices` name it), the statistics, and `deviation_a`/`deviation_b`. Neither job runs inside a request, so neither can time out at nginx's five minutes. `sign` says what decides which side of B a vertex is on: `normal` (the default; B's outward normal at the nearest surface sample, the numbers this route has always returned) or `enclosure` (negative where B's solid encloses the vertex, positive where it does not, by a ray count over B with its round open ends closed and B's winding number where closing a long thin gap would invent a sheet; the magnitudes are identical). The normal's sign is wrong where the nearest sample lies on a piece buried inside B, which a body assembled from interpenetrating closed pieces (the `original` pathway) has: the two rules put 22.4 % of the Voxel remesh's vertices of Inferior c21768 on different sides against the original (2026-10-16; 21.8 % on 2026-10-15). `enclosure` costs seconds to tens of seconds on a 200,000-vertex mesh (Voxel remesh against the original at load 13 to 15, 2026-10-16: Inferior c1178 3.7 s and +403 MB, RC1 c606 8.5 s and +591 MB, Inferior c21768 24.2 s and +759 MB, 32.5 s with `both`; RPC1 c2628, long in Z, 21.0 s and +548 MB, 44.9 s and +721 MB with `both` under the previous revision and not measured again) and reports its own counted stages ("difference: closing the open ends of mesh B", then "difference: which side of mesh B", then "difference: which side of mesh B (open ends)" for the vertices that need the winding number). B need not be closed, and the `original` pathway is not (c1178 has 3,282 boundary edges, c21768 3,028, c606 17,098): on an open surface the plain upward ray count depends on the ray direction (it changes the side of 0.2 to 2.3 % of a Voxel remesh's vertices against the original, 6.5 to 12 % against the tube build). So each open boundary piece is closed with a fan to its centroid, which makes the count the same from every direction; a fan over a *round* piece (the end of a branch) is believed, and a fan over a long thin one (a crack in the surface) is not, since it is a sheet B does not have: the vertices it could reach are placed by the generalized winding number of B as it is (inside above one half; computed exactly, from the count of the closed surface minus the solid angle of the fans not believed). The caps decide only the sign, never a magnitude. Measured against that winding number, computed apart from the rule, the sign is wrong on 0, 0.0005 % and 0.0005 % of the 200,000 vertices of c1178, c606 and c21768 where the winding number is confident (under 0.2 or over 0.8), against 0.074, 0.091 and 0.789 % for the bare upward count and 0, 0.0005 and 0.67 % for one fan over every piece (c21768 has a 382 µm slot around 43 µm² that gets a 1,563 µm² fan); it is the same along +z, +x, +y and -z except for one vertex that lies 0.03 nm from B's surface. Where the winding number itself is between 0.2 and 0.8 (12 vertices examined on c606, 890 on c21768) the open surface does not say which side a vertex is on, and the sign there is a convention (`docs/backend.md`). The result counts the vertices the winding number put on the other side from the count over the capped surface: `sign_overruled` for mesh A (1,380 on c21768, 0 on c1178 and c606) and `sign_overruled_b` for the reverse field (0 for a closed A). `both: true` also measures B against A, by the same rule and at twice the cost: `distance_b_um` for the vertices of mesh B, with `stats_area_b`. The result says `sign_by`, and always names mesh B (`mesh_id_b`, `n_vertices_b`) so a client holding it can check it is the one compared. `stats_area` and `stats_area_b` hold `mean_abs_um`, `rms_um`, `p95_abs_um`, `p98_abs_um`, `max_abs_um` and `mean_signed_um` weighted by the surface area each vertex stands for (a third of its faces; the statistics beside them count every vertex once, and on an unevenly tessellated mesh say something else); `p98_abs_um` is the color scale they suggest. Every new field is additive: a request without `sign` and `both`, and a client that does not read them, gets what it did before. The sign rule and `both` are each part of the job's identity (four requests that differ in one of them are four jobs). `copy_b` (a `copy_tag`, optional) names the copy of the cell mesh B is built from and held to when it is not mesh A's, whose copy is the request's `?copy=`: a surface before a setting that moves the annotations (the section correction, the volume's current transforms) held to the surface after it. Each mesh is measured against the annotations of the copy it was built from (`deviation_a`, `deviation_b`), the difference is the distance between the two surfaces wherever they are, and the result says which copies it compared (`copy_a`, `copy_b`) beside `mesh_id` and `mesh_id_b`. A `copy_b` that is not held is a 404; naming mesh A's own copy is the same job as naming none; both copies' serials are in the job's key and in the cached difference's, so loading either copy again retires what was measured against it and nothing else. The blocking `mesh-diff` route refuses a `copy_b` with a 400 The cached difference is keyed by the pair of renderings and the sign rule: `both` is not part of the key, so a one-way result is extended by the reverse pass alone when `both: true` is asked later, and a both-ways result answers a one-way request without a measurement (and without the reverse half) |
| POST | `/api/neurons/{source}/{id}/compare-report-job` | Render compare's report, a color PDF, as a job (`kind: "report"`). Body: `renderings` (1 to 24; each `options` (an option set, the layer's snapshot), `label`, `color` (`#rrggbb`), `pane` (1 to 6), `layer` (1 to 4), `deviation` (its page against the annotations; default true), `stale`, `copy_tag` (the copy of the cell it was built from, a load summary's `copy_tag`, when it is not the request's `?copy=`: a Render compare layer on another registration; a copy that is not held is a 404) and `registration` (that registration in words, for the pages)), `pairs` (`[i, j]` indices into `renderings`, measured both ways; up to 276), `panes` (`number`, `kind` `layers` or `difference`, `layers`, `difference` (`[i, j]`), `snapshot` (a `data:image/png;base64,` or `data:image/jpeg;base64,` picture of the pane; anything else is left out)), `views` (`view`, `xy1`, `xz1`, `yz1`; `view` needs `camera`: `direction` from what is looked at toward the camera, `up`, `flip_z`), `sign` (`enclosure`, the default, or `normal`), `addendum`, `page` (`letter` or `a4`) and `created` (the browser's date and time, for the cover). Answers `{job_id, status, kind, weight_mb, pages}` at once; a request that names no viewpoint it can draw, a zero camera direction or a pair that is not two renderings is a 400. The surfaces and measurements come from the service's caches (`SbfsemService.compare_report`), so what the panes built is free. Each rendering is built from and held to its own copy's annotations, and a pair across two copies holds each surface to its own (as `copy_b` does); renderings of two or more copies add a summary page comparing the registrations (what each moved of the cell's own annotations, the link steps at its positions, the sections that moved as one, the curve fit's pulls), and every copy's serial is in the job's key. The poll's `result` says what the file is: `filename`, `bytes`, `pages`, `seconds` and `notes` (a rendering that could not be built or measured, which gets pages that say so). A `DELETE /api/mesh-jobs/{id}` of a running report stops it at its next step (`cancelled`), the build it is in the middle of with it. Weighed at the gate as the heaviest of its builds and measurements plus 700 MB for the drawing |
| GET | `/api/compare-reports/{job_id}` | the PDF a finished report job made (`application/pdf`, `Content-Disposition: attachment`), for the ten minutes a finished job is kept; 404 for an unknown or expired job, 409 while it is not done; a signed-in Viking user must be allowed the job's volume |

## Neurons

**One copy of a cell per setting.** The server holds a separate copy of a cell
for each setting it is loaded with: Viking's correction mode and whether the
volume's current section transforms are applied, named `<mode>.<0|1>` (for
example `neighbor.1`; a tag with a retired mode, `curvefit.1` or `all.1`, from a
page or caller from before 2.42.0, names the same copy). The settings are per tab, so two tabs (or two people)
looking at one cell with different settings never change each other's cell.
A load answers with its copy's `summary.copy_tag`, and with `summary.positions`, the moves that
copy's annotations were given (the tokens of the current transforms and of the section
correction, joined by `|`; `null` at the stored positions): the tag is what was asked for, and a
correction asked for while the service is down leaves the cell uncorrected under the same tag, so
a client caching anything drawn from the positions keys it on both, as the server's disk mesh key
does. Every route under
`/api/neurons/{source}/{id}` takes `?copy=` to be answered from that copy (the
page adds it to every request and download link), and without it the copy
loaded most recently answers. A copy asked for and not held is a 404
("… is not loaded with the setting …"). The measurement jobs
(`mesh-deviation-job`, `mesh-diff-job`) are no exception: they build and measure
the copy `?copy=` names, and a job is shared only between requests for the same
copy (the copy's serial is in its key, so a cell loaded again is not handed the
old copy's numbers). A difference may also be asked **across two copies**, a
surface before and after a setting that moves the annotations: see `copy_b` on
`mesh-diff-job`. Render compare holds a layer on another registration this way
(2026-10-20): it loads that registration's copy with `POST /api/neurons`
(`live_registration`, `section_corrections`, no `manual_moves`; the server keeps
it beside the tab's own, up to the eight plain copies of a cell), builds and
measures with its `copy_tag` as `?copy=`, reads its `/nodes` and
`/closed-curves` with it, and sends it as a report rendering's `copy_tag`.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/neurons` | what is loaded on this server, by anyone; signed in with Viking, only volumes you may open |
| POST | `/api/neurons` | body `{id, source, include_synapses, transform, refresh, live_registration, section_corrections, check_fresh}`: only `id` is required; `source` is Inferior Monkey when left out (and the volume it names, or that default, must be one the account may open: 403 otherwise); `include_synapses` and `check_fresh` default to true, `refresh` to false, `transform` to `Standard`. The flags are booleans, and text that spells one (`"false"`) is read as it spells; `null` reads as false. `section_corrections`: `off`, `neighbor`, or `true`/`false` (`curvefit` and `all`, the modes Viking's service ran until 2026-10-27, are accepted and read as `neighbor`). A copy already held is answered as it is only if it was loaded with the synapses a load asks for and with the transform it names; otherwise the cell is loaded again. A copy held, or read from the disk cache, is first checked against Viking (one `StructureFreshnessBatch` request for the cell's own annotations, at most every 30 s per copy, whatever `check_fresh` says) and fetched again past the cache when Viking has a newer edit or another count; `refresh` skips the check, an offline server never asks, and a question Viking does not answer leaves the copy as it is. `manual_moves` (optional): a person's own moves of the cell's annotations by the setting they were made under, `{"neighbor.1": [{"id", "dx_um", "dy_um", "dz"}]}` (a set under a retired mode's tag, `curvefit.1`, joins that setting's, the setting's own named last) (X and Y in µm, Z in whole sections; at most 100 µm, 50 sections and 20,000 moves; a bad move is a 400): the set of the setting loaded is applied after the correction to a copy made from the plain one, whose `copy_tag` is `<setting>.m<token>`; the summary's `manual_moves` says what was applied, `positions` ends `manual:<token>`, and `/nodes` gives each moved annotation `manual_shift_um` (X, Y, Z in µm) and `manual_dz` (sections; `z_section` is then the moved section). Never written to Viking A cell of a volume from outside Viking (`kind` `webknossos`) that the server neither holds nor has traced on disk, or any `refresh` of one, is read from its source first, which takes up to minutes (the largest cell of the first webKnossos volume, 11,348 blocks: about 2 minutes): since 2.102.0 the answer is then **202** `{job_id, status, kind: "load", weight_mb}`, a job to follow at `GET /api/mesh-jobs/{job_id}` (`progress` `{stage: "reading and tracing blocks", done, total}`, the cell's blocks; `result` `{loaded, id, source}`; `DELETE` stops it between rows of blocks), and once it is done the same request answers from the copy the server holds (send `refresh: false` then, or it is read again). Loads of one cell at once share the job. Until 2.102.0 the read was in the request, and nginx's 5 minutes cut off a large one (504) |
| POST | `/api/neurons/import` | multipart upload of a neuron JSON file. The cell is held under the settings the file was saved with and replaces the copy of that cell held with the same ones; a file for a volume the account may not open is a 403 |
| GET | `/api/neurons/{source}/{id}` | summary plus synapse counts; the summary's `copy_tag` names the copy it describes |
| DELETE | `/api/neurons/{source}/{id}` | unload: the copy named by `copy`, or every copy when none is named |
| GET | `/api/neurons/{source}/{id}/nodes?cell_only=` | annotation table |
| GET | `/api/neurons/{source}/{id}/edges` | location links |
| GET | `/api/neurons/{source}/{id}/synapse-points` | every synapse of the cell as one point (GraphApp's synapse dots until 2.154.0; the viewer no longer asks for it): `[{synapse_id, type, location_id, xyz_um, z_section}]`, `type` the synapse counts' `local_name`, the annotation `Unique` marks (nearest the synapse's median section, where the 3D render's markers are drawn); `[]` for a cell with none |
| GET | `/api/neurons/{source}/{id}/skeleton` | per-segment polylines |
| GET | `/api/neurons/{source}/{id}/parts?thick_um=` | the cell's annotations as soma, thick and thin, by Location ID (2.129.0, `sbfsem.analysis.parts`): `soma` (the stack of its widest annotation, when that is 1.5 µm or more in radius), `thick` (the rest at least `thick_um` in radius; left out, `auto_thick_um`, twice the median radius outside the soma), `thin`, `counts`, `soma_radius_um` |
| GET | `/api/neurons/{source}/{id}/closed-curves?z_section=` | splined outlines (Viking's registered curves as they are). The reply is kept as made, by the cell's annotations (as Viking's StructureFreshness names them) and the moves applied to them (the summary's `positions`), so a copy loaded again at positions already seen is answered at once; a cell with no stamp (an imported file) is made each time |
| GET | `/api/neurons/{source}/{id}/annotation-wire?gain=0.5&fit=quadratic&size_tolerance=1.5&break_ratio=2.5&lines=12&ring_spacing_um=0` | the annotations as a wireframe, each ring averaged along Z over a window `gain` times its radius (`sbfsem.geometry.annotation_wire`): `rings` (each `[z, x0, y0, x1, y1, ...]`, closed), `lines` along the chains (each `[x0, y0, z0, ...]`), `ties` (flat segment pairs), counts, and `moved_um` (how far averaging moved each ring) |
| GET | `/api/neurons/{source}/{id}/annotation-wire/export/{obj,ply,stl,csv,tsv,npy,npz,h5}?gain=0.5&fit=quadratic&size_tolerance=1.5&break_ratio=2.5&lines=12&ring_spacing_um=0&wireframe_thickness_um=0.05` | the annotation wireframe as a file, built with the same six settings as `annotation-wire` (the viewer passes the ones it draws with), so the file holds what is on screen: every ring, line and tie as a line segment in microns, shared endpoints one vertex. The formats are the mesh wireframe's (`export/{fmt}?wireframe=true`) less SWC: OBJ `l` and PLY `edge` elements, STL rods `wireframe_thickness_um` in radius, CSV/TSV one row per edge with both endpoints, NPY `(M, 2, 3)` segments, NPZ and HDF5 `vertices` and `edges`. OBJ and PLY comments and HDF5 attributes record the volume, the ID, the units and the settings. Named `c{id}-{source}-annotation-wire.{fmt}` (the volume with the ID); 400 for another format or a cell with nothing to draw |
| GET | `/api/neurons/{source}/{id}/annotators?tolerance_s=3600` | who Viking attributes each of the cell's annotations to now, cell and child structures together, live: per username `annotations`, `fraction`, `as_placed`, `revisions`, `restamped`, `structures`, `first`, `last`; plus the cell's `revisions`, `restamped`, `bulk_edits` and `owner`. Viking keeps only the **last writer** of an annotation, so these are shares of the record, not of the work |
| GET | `/api/neurons/{source}/{id}/skeleton/check` | loops, unlinked pieces, Terminal marks, jumps, hairpins, spikes, spokes, stubs and lamellae of the annotation graph, each with its Location IDs, links, anchor, length and where it is fixed (`viking` or `export`). Since 2.175.0 an unlinked piece's `extra` keeps `nearest_id` and `gap_um` (the cell's nearest annotation, center to center) and adds its closest approach to any other piece, rim to rim (`near_from_id`, `near_to_id`, `near_xy_gap_um`, `near_reach_um`, `near_piece_id`, the other piece's anchor or `null` for the cell, `near_piece_size`), the link that most likely joins it from the pieces' spanning tree (`join_from_id`, the row's anchor, `join_to_id`, `join_xy_gap_um`, `join_reach_um`, `join_piece_id`, `join_order`, `join_first` and `join_carries` as anchors, `join_marked_ids`) and `candidate_link`; a `terminal` row has `mark`, `reason` (`linked`: `n_links`, `through`; `near`: `near_id`, `near_xy_gap_um`, `sections_apart`, `candidate_link`) and `piece_id`; `summary` has the piece, loop and spoke totals, both cable lengths, `dropped_links`, and the lamella totals: `lamella_net_um` (the chains less what they replace, no link inside the outlines counted) and `lamella_written_net_um` (what an SWC written with the chains gains, the links joining each chain to the cell included; `lamella_joins_inside_um` of those lie inside the outlines) |
| GET | `/api/neurons/{source}/{id}/shift-summary?pair=correction` | what the section correction and the volume's current section transforms did to the cell's own annotations, and whether the links across sections agree better after (`sbfsem.analysis.shifts`; milliseconds, so a plain GET), for the copy named by `copy`. `pair` is the move the `links.verdict` and `coherent_sections` are about: `correction` (registered to corrected, the default), `transforms` (stored to registered, the stos edits) or `both` (stored to corrected). `applied` says which stages this copy has. `pairs` has, for all three pairs, `n_annotations`, `n_moved` (more than 0.5 nm) and the `median_um`, `p95_um`, `p99_um` and `max_um` of the moves of those that moved. `links` has `n_links` (Viking links between two of the cell's annotations on different sections), `stages` (`stored`, `registered`, `corrected`: the sideways step along those links, `median_um`, `p90_um`, `p99_um`, `max_um`, `n_over_1p5_um`; `null` without links) and `verdict` (how the pair changed the steps: `n_shrank`, `n_grew`, `n_within_5nm` and their `share_*`). `coherent_sections` lists the sections where the annotations moved as one, strongest first: at least 4 annotations, a resultant ratio `abs(sum v) / sum abs(v)` of 0.6 or more and a mean move (every annotation counted) of 0.2 um or more; each has `section`, `n`, `mean_dx_um`, `mean_dy_um`, `mean_um`, `resultant`. A 422 for another `pair` |
| GET | `/api/neurons/{source}/{id}/damaged-sections` | the damaged sections of the cell's volume and the ones the cell crosses (since 2.43.0; `sbfsem.analysis.damaged`), for the copy named by `copy`. A damaged section is one the volume's slice-to-volume registration was built without (`NonStosSectionNumbers`); Viking's section-correction service lists a set's as `CorrectionSet.damaged_z` (service 1.6.0 on), corrects no other section from them and shifts each on its own. The list is the one the cell's correction status carries (`section_correction.damaged_z`), else the set its correction would use, so a copy loaded without a correction answers too. `volume_name`, `stos_group`, `built_utc`; `listed` (false with a `note` when there is no list: "No damaged sections listed for RC1", not a Viking volume, no set published, the service not answering); `damaged_z` (every one, ascending); `sections` (the ones the cell crosses, ascending: `z`, `n_annotations` of the cell's own on it, `n_links_over`, the links between two of them that skip over it, as InferiorMonkey's 916 to 935, which hold no annotation, are crossed); `n_annotations` and `n_links_over` (their sums). The viewer asks only while *Mark damaged sections* is ticked |
| GET | `/api/neurons/{source}/{id}/registration-quality` | how the copy named by `copy` (a registration) lines the cell up, and what it does to what each section image shows (`sbfsem.analysis.registration_quality`; milliseconds): `copy_tag`, `correction` and `transforms` (what its load asked for and got), `moves` (`transforms` and `correction`, as `shift-summary`'s `pairs`), `n_links` and `links` (the sideways step of the cell's links between sections at this copy's positions: `median_um`, `p90_um`, `p99_um`, `max_um`, `n_over_1p5_um`), `coherent_sections` (how many moved as one), `radius_um` (5), `distortion` (pairs of the cell's own annotations on one section within `radius_um` of each other at their stored positions: how much the registration changed the offset between the two) and `synapse_drift` (each synapse against the cell's nearest annotation on its section within `radius_um`: how much their offset changed), each `n`, `median_um`, `p95_um`, `max_um`, `n_over` and `share_over` (over 0.25 µm), and `pulls` (annotations the curve fit pulled toward one `pull_ratio` (4) times as wide; `null` where no fit ran) and `outline_moves` (since 2.36.0: traced outlines it moved off the outlines linked to them, as `GET /api/correction-log` lists them; `null` where no fit ran). A person's own moves are not counted. `tools/registration_quality.py` asks it of every registration of many cells |
| GET | `/api/neurons/{source}/{id}/correction-pulls?ratio=4` | the cell's own rows of `GET /api/correction-log` (since 2.23.0), for the copy named by `copy`: the annotations Viking's curve fit pulled toward a linked annotation at least `ratio` (1 to 50, default 4) times as wide, in the log's fields (`source`, `neuron_id`, `copy_tag`, `mode`, `checked`, `note`, `service_version`, `stos_group`, `n_annotations`, `n_moved`, `n_next_to_wider`, `pulls`, `n_outlines`, `n_outlines_moved`, `outline_moves`), with the `ratio` asked, `ratio_sent_to_viking: false` and the `outline_rule`. A copy loaded without a section correction is `mode` `off`, not checked; under `neighbor`, or not applied, it is unchecked with a `note`. A copy with manual moves answers with its base copy's pulls (the moves come after the correction). The cell panel's Position shift section shows them; a 422 for a `ratio` outside 1 to 50 |
| GET | `/api/neurons/{source}/{id}/morphometrics?bracket=true` | adds `length_floor_um` and `length_floor_by_radius_um`, the shortest path that still passes through every annotation (seconds on a large cell; `null` without `bracket`) |
| GET | `/api/neurons/{source}/export-bulk/swc?ids=&pattern=c{id}&swc_branch_types=false&refresh=false` | a zip of one SWC per structure (at most 200; they need not be loaded) plus `manifest.csv`; the archive stops starting structures after 240 s (`BULK_EXPORT_BUDGET_S`, under the gateway's 300 s) and sends what it built, each structure not reached a manifest row whose `error` begins `NotAttempted` (ask for those again); `pattern` takes `{id}`, `{volume}`, `{label}`; `swc_relax`/`swc_relax_bound`, `swc_lamellae`, `swc_sampling` and `swc_radius` as the single export; `bracket=true` adds the two length floors to the manifest; every cell is drawn the same way: `live_registration=true|false` and `section_corrections=off|neighbor` (`curvefit` and `all` read as `neighbor`), the server's defaults when absent (a loaded cell drawn otherwise is fetched again for the archive; until 2026-09-25 a loaded cell went in as loaded and the rest at their stored positions); the manifest's lengths are the annotation graph's, and `swc_rows`/`swc_length_um` the file's own; a structure that fails is a manifest row with its `error`, not a failed archive; the response headers `X-Archive-Asked`, `-Written`, `-Failed` and `-Not-Attempted` count the structures, so a client that does not open the zip can tell a short archive from a whole one |

## Meshes

| Method | Path | Notes |
|---|---|---|
| GET | `/api/neurons/{source}/{id}/mesh` | `method`, `smooth_iterations` (0 to 50; the mesh, export, diff and render-prefs routes all take the same range, and the viewer offers 0 to 10), `reduce_fraction`, `pixel_size_um`, `curve_avg_discs` (0 to 3) and `curve_avg_paths` (0 to 2): Closed curve's averaging of its staircase (`sbfsem.geometry.curve_average`), both 0, which is off, unless set — each disc is averaged with its neighbors along its chain of links over that many of its own radii (smaller discs less, larger discs more), each traced outline over that many microns along its chain, and the finished surface over the same length, except where a process is a pixel or two across; Cylinder, Tube and Hybrid read `curve_avg_discs` too since 2.7.0 (the discs their tubes run through are averaged first), Hybrid reads both, and Closed curve both, and a surface with both at 0 has the cache key and the mesh id it had before the options existed; `curve_links_um` (0 to 20, 0 off: Closed curve draws a link whose discs are at least that far apart as a curve through the chain's discs, `sbfsem.geometry.curve_links`), `curve_tie_um` (0 to 20, 0 off: Closed curve joins separate bodies of its raster up to that far apart with ties, `sbfsem.geometry.curve_ties`), `curve_blur` (`box`, `plane` or `none`, default `box`: how Closed curve blurs its raster before marching cubes, `sbfsem.geometry.volume.CURVE_BLURS`; MATLAB's 3x3x3 box, within each section only, or not at all, 2.74.0), `curve_bridge_um` (0 to 10, default 1: the widest skip between traced sections that is interpolated) and `curve_link_bridge_um` (0 to 50, default 5: the most Z a link is followed across skipped sections) — the last two Closed curve's and Hybrid's, the first two Closed curve's alone, each left out of the cache key at its default, so a surface built before they existed keeps its key and mesh id; `surface_smooth_um` (0 to 2, 0 off, every method: the finished surface smoothed over that length, no annotation moved, `curve_average.smooth_surface`) and `exact_tube_deg` (0 to 60, 0 off: Cylinder, Tube and Hybrid under Voxel remesh and Ultraliser draw a thin stretch's pairs of discs within that many degrees of vertical as the hull of the two discs, exact at both sections, `unify.DiscHull`), both since 2.9.0 and left out of the key at 0; `tube_depth_um` (0 to 5, 0 off, since 2.49.0: the most a disc link's tube reaches above and below its axis, in µm, under Cylinder, Tube and Hybrid on Voxel remesh and Ultraliser and under Closed curve, where each link is also drawn as that tube on every section it reaches; `remesh.depth_scale`, `unify.FlatCapsule`), left out of the key at 0; `clip_ipl` with `keep_above` (the viewer's Clip IPL), `clip_z` (a cut at a Z in microns: for scripts, the viewer has no control for it), `color_by_strata`, and `ipl_method` (since 2.31.0: how the IPL clip and coloring measure depth, `column`, along Z as MATLAB did, the API's default, or `normal`, along the INL and GCL surfaces' normals, which the viewer sends; read only with `clip_ipl` or `color_by_strata`); every technique knob (and `voxel_detail`, 0.25 to 3, which scales the voxel pathways' grid: the API and the client carry it, and the viewer has no control for it); `method=poisson` (alias `screened`, since 2.55.0: Screened Poisson from the annotations' own points, `sbfsem.geometry.poisson`) with `poisson_um` (0 to 1, 0 automatic: the finest cell in µm), `poisson_weight` (0 to 32, default 4: the screening weight α) and `poisson_faces` (0 to 5,000,000, default 1,000,000, 0 no cap: the Face cap), read only by that method and kept out of every other method's cache key; it needs the optional pymeshlab, as MeshLab remeshing does; `meshlab` (`none`, `isotropic`, `qem`, `poisson`) with `meshlab_edge_um`, `meshlab_fraction`, `meshlab_depth` — a MeshLab remesh after the technique, 400 with the reason when the server lacks the optional pymeshlab (`/api/build` reports `meshlab: true/false`). Every mesh also carries `mesh_id`, a short id of that exact cached render (null once it is clipped), which a measurement job answers with so the numbers can be attached to the mesh a client already holds; and, for the whole-cell grid of Voxel remesh, Convolution and Ultraliser (and a Hybrid's disc half on them), `voxel2_um` (the voxel it was contoured at), `voxel2_asked_um` (the one typed, or the annotations' own for `voxel2_um=0`), `voxel2_coarsened` and `voxel2_reason` (`floor`: under 0.02 µm typed, 0.04 µm sized from the annotations; `faces`: past the raw-triangle budget, `unify.raw_budget`: three per triangle of the Face cap, at least 600,000 and at most 10,000,000; `work`: past the evaluation budget, `unify.work_budget`), all `null` for other techniques |
| GET | `/api/neurons/{source}/{id}/render-estimate?…` | what a render with the mesh endpoint's query parameters would cost on the copy named by `?copy=`, answered before anything is built and outside the build queue (`sbfsem.service.estimate`). For `closedcurve` and `hybrid` (`applies: true`): `voxels` (the outline raster's tiles, counted exactly; `null` under 0.005 µm, where they are not counted), `faces` (exposed voxel faces, split as `faces_plane` and `faces_across`, scaled from a raster of the cell at another pixel: in the sections' planes as 1 / pixel, between sections as 1 / pixel², within 2 % on RPC1 c2628, Inferior c16137 and RC1 c410; a cell traced from a segmentation, such as a webKnossos cell, scales its in-plane faces by its own law since 2.105.0, measured from a second raster at √2 times its reference's pixel, its excess over 1 / pixel fading to none at the traced voxel: within 1 to 2 % on two webKnossos cells, where 1 / pixel was up to 22 % short), `triangles` with `triangles_per_face` (the cell's own, from a contoured raster at 0.1 µm or a build at 0.1 µm or finer; `triangles_range` is 1.4 to 2 per face when none says), `peak_mb` (the build) and `serve_mb` (what serving the finished mesh adds in the web process: 65 MB and 28 bytes a triangle since 2.19.6, 300 bytes a triangle before), `server_mb` (their sum), `seconds` (production's, build and serialization), `download_mb` (the binary reply the page collects, 18 bytes a triangle; `json_mb` until 2.71.0) and `tab_mb` (the memory the browser grows by, the tab's and its GPU's: 90 bytes a triangle since 2.75.0, 60 before), `limits` (`voxels` 300,000,000, `faces` 10,000,000, or for `closedcurve` as many up to 20,000,000 as a build of them peaks within `memory_mb` (`estimate.surface_limit`, the limit the build itself refuses past since 2.71.0), `memory_mb` this server's `SBFSEM_MESH_MEMORY_MB`, `tab_mb` 2,400; until 2.71.0 `json_mb` 500, the longest JSON Chrome parses), `over` (which of `voxels`, `faces`, `memory`, `page` the options are past), `finest_um` (the finest pixel, to the thousandth of a micron, that fits every limit with 5 % to spare, as the server's own refusal names it; `null` when not even 1 µm fits; its raster is counted against the voxel limit also when the pixel asked for fits, since 2.109.2) and `binding` (the limit that sets it), `basis` (`{kind: built | reference, pixel_um}`: what the faces were scaled from; for a cell traced from a segmentation also `detail`, `{excess, at_um, detail_um}`: the in-plane law, `estimate.OutlineDetail`), `averaging`, `outlines`, `hybrid_discs`, `estimate_s`, and `cell`, `source`, `copy`. A Hybrid whose outlines and discs are one field (`voxel2` or `ultraliser` on a cell with traced outlines and discs, 2.7.0) is priced as the build gate prices it since 2.20.2: `peak_mb` is the gate's price of the sheet the gate plans, planned at the pixel asked so the gate finds it made, or, past the raster the web process makes (20 million voxels, 900,000 exposed faces), at the finest pixel coarser than it that may be rastered and carried to the pixel asked, the outline raster's own price held at a 20-million-voxel raster's; `triangles` is the Face cap and the outline half's own, what the build keeps; and `one_field` says how: `{pixel_um, planned, raw_triangles, outline_triangles, voxel_um, reason}` (`planned` when it is the pixel asked; `voxel_um` and `reason` are the plan's), `null` for any other build. While another raster holds the slot the plan is made in, the answer is the two halves' price, `approximate`. Over a limit its `finest_um` is searched from the pixel asked up. Past the server's memory with Join bodies or the smoothing on (both only add memory), `alternatives` lists `{off: joins | averaging | both, set, finest_um, fits}`: the options that turn it off, the finest pixel that then fits, and whether the pixel asked for does (an empty list otherwise). A cell with nothing to rasterize answers `empty: true`. Every other method answers `applies: false` and the build gate's `peak_mb`; a Cylinder or Tube build under a field pathway (`voxel2`, `convolution`, `ultraliser`) adds `field` (since 2.18.0), the Fine voxel the build would contour at, sized as the build sizes it (`unify.plan_voxel`) on the build's own pieces without contouring: `voxel_um`, `typed` (a Fine voxel was typed) with `typed_um` and `asked_um` (it held to 0.02 to 0.3 µm, or the annotations' own when automatic), `coarsened` and `reason` (`floor`, `faces` for the raw-triangle budget, `work` for the field evaluations), `area_um2`, `voxel2_faces`, `raw_budget`, `raw_triangles`, `triangles` (kept, after the Face cap), `work` and `work_budget`, `peak_mb` (what a build drawing those raw triangles peaks at: 310 MB and 0.445 MB for every 1,000, 0.37 MB more when the cap decimates them: a sheet over its cap, or a Decimate under 1; under a cap over a million, which decimates in chunks since 2.19.4, 500 MB for a chunk instead) and `gate_mb` (the build gate's price: the whole budget a cap allows over 3 million, and since 2.19.2 never less than `peak_mb`, the sheet the build is sized to draw), `cap_for_asked` (the least Face cap, to 10,000, that builds `asked_um`, with its `voxel_um`, `raw_triangles`, `triangles`, `peak_mb`, `gate_mb`; `null` when the cap is not what holds it or none does), `uncapped` (the same for Face cap 0; `null` when the cap is 0), `finest_um` (the finest voxel any cap allows the cell) and `finest_at_cap_um` (this cap's), and `estimate_s`. The page marks what will not build as set from these (`renderconflicts.js`). Answers are kept per copy of the cell and options; a build of the cell feeds the next answer (a later one is scaled from it), and a size finer than 2.5 times a count of the cell (a traced cell is built at 0.25 µm on load) needs one raster of it at 0.1 µm, contoured for its triangles per face, made once per copy of the cell: in the background as soon as an estimate of the cell is asked at a coarser size, else by the first request that needs it (2026-10-16, load average 12: 4.3 to 7.0 s for RC1 c410, Inferior c16137 and RPC1 c2628, then 0.06 to 0.3 s an answer, and nothing for one already given) |
| GET | `/api/neurons/{source}/{id}/mesh.glb` | binary glTF, for a WebGL loader |
| GET | `/api/volumes/{source}/boundary/{layer}/mesh?decimate=` | the fitted INL or GCL surface as a renderable sheet |
| GET | `/api/volumes/{source}/ipl-thickness?grid=60&near_um=25` | how thick the volume's IPL is (since 2.31.0): on a `grid` × `grid` lattice of columns (10 to 200) over the overlap of the two fits, each measured at its midpoint between the surfaces, counting only columns with a marker of each layer within `near_um` in XY. `normal_um` and `column_um` (the thickness along the layers' normals and along Z: `median`, `p5`, `p95`, `min`, `max`), `column_over_normal`, `thinnest` and `thickest` (`x_um`, `y_um`, `thickness_um`, `column_um`), `inl_tilt_deg`, `gcl_tilt_deg` and `normals_angle_deg` (each layer's angle from the XY plane and the angle between the two normals), `columns`, `near_columns`, and `map` (`x_um`, `y_um`, `thickness_um` rows by Y, null where no marker is near). 400 for a volume with no boundary markers (Cped, RPC1, RPC2) |
| GET | `/api/volumes/{source}/flatten-frame?by=volume` | where the volume's IPL lies laid flat `by` a way (since 2.133.0): `warp`, `tilt` or `volume` (the way a site admin set, else warp). `x_um` and `y_um` (the X and Y its boundary markers span in that frame, to whole µm outward), `inl_z_um` (0) and `gcl_z_um` (the flat GCL sheet's Z: the warp's thickness, a tilt's signed GCL plane), `n_markers`, `by`, and under tilt `tilt_deg`. Volume alignment spreads a new grid's lattice over it. 400 for a volume with no boundary markers |
| GET | `/api/volumes/{source}/vessels/mesh` | every traced blood vessel in the volume, decimated |
| POST | `/api/neurons/{source}/{id}/mesh-diff` | (blocking; the viewer uses `mesh-diff-job`) body `{a, b, samples, sign}` of two option sets (`sign` is `normal`, the default; `sign: "enclosure"` and `both: true` are refused with a 400 that points at `mesh-diff-job`: the enclosure test adds 430 to 790 MB and seconds to minutes on a 200,000-vertex mesh, and this route has neither the memory gate nor a job's progress, and the response is mesh A only; the response says `sign_by`); mesh A with per-vertex signed distance (µm) to B in `vertex_data`, plus mean/RMS/p95/max, the sampling resolution, and `deviation_a`/`deviation_b`: each rendering's absolute deviation from the cell's own annotations (mean/p95/max, direction split, unsupported volume in µm³, and the three figures of the exterior surface that `mesh-deviation` describes) |
| POST | `/api/neurons/{source}/{id}/mesh-deviation` | (blocking, so it can end as a 504 on a large cell; the viewer uses `mesh-deviation-job`) body: one option set (as one side of `mesh-diff`); that rendering held to the cell's own annotations point by point: the mesh with each vertex's absolute distance (µm) to the nearest annotation in `vertex_data`, `rim_xyz` / `rim_um` — points along the annotations' rims with each one's distance to the surface, every `rim_stride`-th of `n_rims` (at most 50,000) — `scale_um` (98th percentile of both pooled) and `deviation`, the averages those distances produce, and with them how much of the render is buried inside itself: `exterior_um` (the surface mean over the surface that can be seen; null when none can), `hidden_fraction` (the share of the surface area that is hidden, because a hair outside it along its normal is still inside the mesh) and `annotation_exterior_um` (the rim mean over the rims the render does not enclose; null when it encloses all) |
| GET | `/api/neurons/{source}/{id}/render-prefs` | the render settings attached to this cell on the server (`{"render": null}` when none) |
| PUT | `/api/neurons/{source}/{id}/render-prefs` | attach a render option set to this cell; validated like the mesh endpoint's options, returned with defaults filled. It keeps the view's own options with the geometry (`clip_ipl`, `keep_above`, `color_by_strata`, `clip_z`; a cut that is off is left out of the stored document). `ipl_method` is taken and never stored: how depth is measured is the page's setting, not a cell's. `{id}` is a 32-bit structure ID (422 otherwise); the server holds at most 5,000 attached renders (507 past that, for a cell that has none yet) |
| DELETE | `/api/neurons/{source}/{id}/render-prefs` | remove the attached render |
| GET | `/api/neurons/{source}/{id}/last-modified` | the cell's newest annotation as Viking has it now (asked live, never answered from the disk cache, which has no expiry): `{id, last_modified, username, xyz_um}`; `last_modified` is the UTC instant, written with a `Z` (Viking labels UTC wall-clock time Pacific, which read 7 h late), `xyz_um` is the annotation's place in the loaded cell, `null` for a synapse annotation of a child structure. 404 when the cell has no annotations; 502 when Viking cannot be asked |
| GET | `/api/neurons/{source}/{id}/freshness` | `{loaded, live, stale, surface_stale, children_stale, links_stale, loaded_count, live_count}`: the cell's own annotations as the loaded data has them and as Viking's `StructureFreshness` reports them now (never from the cache), dates in UTC. `surface_stale` when the newest edit is later, the count differs (so a deletion counts) or its LocationLinks differ (`links_stale`: their count, or a newer newest link, since a link made or removed between existing annotations moves no stamp). `children_stale` when only its child structures differ, by count or, since 2026-11-20, by their newest edit (a synapse retagged or moved) |
| POST | `/api/neurons/freshness` | the same for many cells at once, one Viking request per volume: `{"cells": [{source, id, copy?}]}`; a cell that cannot be answered has `freshness: null` and its `error`. The page's minute check sends `?timer=1`, which changes nothing in the answer and makes the admin's Activity count it as a poll (2.158.0) |
| POST | `/api/neurons` with `check_fresh: false` | load without the freshness check (the viewer asks for a whole batch afterward) |
| GET | `/api/neurons/{source}/{id}/synapses/{type}/mesh?radius_um=&shape=circle` | a marker per synapse of the type: `shape=circle` (the default) a sphere of `radius_um`, as MATLAB's `synapseSphere` drew them; `shape=oval` an ellipsoid aligned to the annotation's own `LINESTRING` axis, which shows which way each synapse was drawn |
| GET | `/api/neurons/{source}/{id}/closed-curves/mesh?thickness_um=` | extruded outline slabs |

`MeshDTO` carries flat `vertices` and `faces` buffers plus `bounding_box_um`,
`surface_area_um2` and `volume_um3`. `vertex_data` holds per-vertex IPL depth
when `color_by_strata=true`, measured as `ipl_method` says.

**A flattened IPL** (since 2.33.0): `ipl_flatten=true` (default false) on the
mesh and mesh-job routes, the mesh exports (`export/{obj,ply,stl,glb,dae}`,
wireframes, `mesh.glb`), `skeleton`, `synapses/{type}/mesh`,
`volumes/{source}/boundary/{layer}/mesh` and `volumes/{source}/vessels/mesh`
draws the geometry with each point's Z replaced by its IPL depth fraction,
measured as `ipl_method` says, times the volume's median IPL thickness along the
normals (the `ipl-thickness` route's `normal_um.median`): the INL at Z = 0, the
GCL at that thickness, X and Y unchanged. A point with no depth is left out (a
skeleton segment is split there). The mesh DTO then carries `ipl_flatten_um` (the
thickness), `ipl_flatten_method` and `ipl_flatten_dropped` (vertices, or synapse
markers, left out), and no `mesh_id`; an export's file name ends
`-ipl-flat-<µm>um`, and OBJ/PLY comments, a binary STL's header, GLB
`extras.sbfsem` and DAE `contributor/comments` say what Z is. 400 in a volume
with no boundary markers. SWC and JSON exports are never flattened, and the
render-prefs route takes the option and never stores it.

**Flattened by tilt or warp** (since 2.124.0): `ipl_flatten_by` on the same routes
says how: `warp` (the depth fraction times the thickness, as above), `tilt` (the
volume turned, rigid, so the two parallel planes fitted by least squares through its
INL and GCL boundary markers, one slope shared, are level: the smallest turn of
their normal onto ±Z about the INL plane's point over the markers' middle, which is
then put at Z = 0; no point is dropped and shapes and lengths are kept), or `volume`
(the default: the way a site admin set for the volume, `flatten` in `/api/volumes`,
else warp, so a request that names neither is drawn as before 2.124.0). Under tilt
`ipl_method` is not read. The mesh DTO adds `ipl_flatten_by` (`warp` or `tilt`) and
`ipl_flatten_tilt_deg` (the angle turned); under tilt `ipl_flatten_um` is where the
GCL's plane lies (signed, µm from the INL's) and `ipl_flatten_dropped` is 0. A
tilted export's file name ends `-ipl-tilt-<°>deg`. The library's
`sbfsem.analysis.boundary.fit_tilt`, `load_ipl_tilt(source)` and
`IPLBoundaries.tilt` / `.level(xyz)` give the same fit (`IPLTilt`: `angle_deg`,
`normal`, `pivot_um`, `gcl_z_um`, `rotation`, `rms_um`, `n_markers`; `apply(xyz)`).

**A grid on the flattened IPL** (since 2.133.0): `ipl_grid` on the same routes
says whether the volume's grid moves what is drawn flattened: `volume` (the default:
the grid a site admin saved for the volume and the way it is laid flat,
`flatten_grid` in `/api/volumes`; none where none is saved), `none`, or a token
`g` and 8 hex digits, which is read as `volume` and only keeps one grid's requests
apart from another's (the viewer sends its hash of the grid it has, so a saved
change is asked for again). A grid `{nx, ny, x_um, y_um, inl_um, gcl_um}` is an
`nx` × `ny` lattice (2 to 20 each way) over `x_um` and `y_um` (low to high) in the
flattened frame, with an offset for each sheet at each point (`ny` rows of `nx`, in
µm, to 0.01, within ±100), interpolated bilinearly between the points and held at
the lattice's edge outside it. With the INL at Z = 0 and the GCL at `G` (the warp's
thickness, a tilt's signed GCL plane), a point moves to
`z + d_inl + (d_gcl − d_inl)·clamp(z / G, 0, 1)`: stretched between the sheets,
moved with the nearer sheet beyond them; X and Y are kept. The drawing only: IPL
depth, `color_by_strata` and every statistic read the markers as before. The mesh
DTO adds `ipl_flatten_grid` (`"8 × 8"`, null without one). The library's
`sbfsem.core.flatgrid.FlatGrid` (`from_dict`, `apply(xyz, gcl_z_um)`,
`check_gap`) is the server's math; the viewer's `flatgrid.js` is the same,
held to it by `tests/fixtures/flatgrid_cases.json`.

### A finished mesh as binary

`GET /api/mesh-jobs/{id}` with `Accept: application/x-sbfsem-mesh` answers a
finished `mesh` job with `Content-Type: application/x-sbfsem-mesh` (since
2.15.0). It is what the viewer asks for: Inferior c1178's Voxel remesh is
7.2 MB instead of 12.7 MB of JSON, 2.99 MB instead of 3.43 MB on the wire, and
the browser has no JSON to parse. Everything else the route answers (a job
queued, running or failed, a measurement, a 404) is JSON whatever was asked,
and so is a mesh the binary cannot carry exactly (below). A client that does
not name the type gets the JSON, byte for byte the reply it got before. The
reply carries `Vary: Accept`. All numbers are little-endian:

| Bytes | What |
|---|---|
| 4 | `uint32`: the header's length `H` |
| `H` | the header: UTF-8 JSON, padded with spaces so the data starts at a multiple of 8 bytes |
| the rest | the data: the arrays the header's `arrays` places |

The header is the poll's JSON with the mesh's arrays taken out: the job's
status fields, `result: null`, and `mesh` with every field of `MeshDTO` in its
order and `null` where `vertices`, `faces` and `vertex_data` go. It adds
`arrays`: `{"vertices": [offset, count], "faces": [offset, count],
"vertex_data": [offset, count] or null}`, each offset in bytes from the start
of the data, each array starting at a multiple of its own element size.
The header comes first, so the whole reply's length is known from its first
bytes: `4 + H` plus the end of the last array. The viewer reads it there to
count a download (through nginx the reply is compressed and has no
`Content-Length`), and reads the body as it arrives, dropping it only after 20 s
with no bytes.

- `vertices`: `int32`, each coordinate (µm) as `rint(v × 10⁴)`, the JSON's own
  fourth decimal. Read it back as `k / 10⁴` in float64 (a division: `k × 10⁻⁴`
  is not always the same number) to get exactly the number the JSON text
  parses to. `-2³¹` stands for `-0.0`. The viewer narrows that number to
  float32 as it reads it (2.75.0) and draws from the same array.
- `faces`: `uint32`, three per triangle.
- `vertex_data`: `float64`, absent (`null`) when the JSON's is `null`.

A mesh is sent as JSON instead when one of its numbers cannot travel this way
exactly: a coordinate beyond ±214,748.3647 µm, one with more than four
decimals, a non-finite vertex or `vertex_data` value (JSON sends those as
`null`). The viewer's reader is `decodeMeshReply` in `static/js/api.js`, the
writer `sbfsem_web/mesh_binary.py`.

Since 2.19.6 the server makes the reply straight from the surface's arrays
(`SbfsemService.render_buffers`, `mesh_binary.encode_arrays`), the same bytes
as before: no Python number is made per coordinate, and a JSON client's lists
are made only when one asks. Measured on production from cached surfaces, the
web process grows by 97 MB for 0.5 s for 1.70 M triangles and 263 MB for
2.0 s for 7.07 M, where it grew by 702 MB for 2.7 s and 2,891 MB for 11.3 s.

## Analyses

| Method | Path |
|---|---|
| GET | `/api/neurons/{source}/{id}/stratification?num_bins=&include_soma=&omit_outliers=&ipl_margin=&ipl_method=` — `ipl_method` `column` (the default: depth along Z, MATLAB's) or `normal` (along the INL and GCL surfaces' normals, the viewer's, since 2.31.0); the reply's `method` says which |
| GET | `/api/neurons/{source}/{id}/synapse-stratification/{type}?num_bins=&ipl_method=` |
| POST | `/api/stratification/export.pdf` — the Stratification chart as a vector PDF. Body `{cells: [{source, id, copy_tag?, label?, color?}], num_bins, include_soma, omit_outliers, ipl_margin, tick_pct, ipl_method, statistics, annotations}` (1 to 50 cells; `color` `#rrggbb`; `tick_pct` 1 to 100, 20 by default; `ipl_method` `column`, the default, or `normal`, as the stratification route). Page 1 is the chart (8 × 4.6 in) and a settings line, which names the method; `statistics` adds the statistics and binned counts, `annotations` every annotation's depth (at most 20,000 rows: 400 past it). 404 for a cell not loaded, 403 for a volume the account may not open |
| POST | `/api/stratification/export.xlsx` — the same chart's data as an Excel workbook (the same body; `statistics` and `annotations` are not read): a Summary sheet (a center and count column per cell by bin number, the statistics in percent, the settings) and a sheet per cell with every annotation's Location ID, section, X/Y/Z, radius, IPL depth (%), depth (µm) from the INL border and the IPL's thickness (µm) through it (since 2.31.0, both measured as `ipl_method` says), and whether it is counted or why not; the settings line, the Summary's settings and each sheet's title name the method |
| GET | `/api/neurons/{source}/{id}/hull` — the dendritic field's convex hull in XY, its area, perimeter, equivalent diameter and moments ellipse (`major_um`, `minor_um`, `elongation`, `orientation_deg`); `?axon=` (Location IDs, commas) leaves the axon out (`n_left_out`, `axon_not_found`) |
| GET | `/api/neurons/{source}/{id}/branches` — segments, orders, Sholl, the soma, primary dendrites and field shape (see *Branches* below) |
| GET, POST | `/api/neurons/{source}/{id}/density` — synapses per µm of dendrite by group, distance and depth, the maps, and directions from a soma (see *Synapse density and direction* below) |
| POST | `/api/stats/compare` and `/api/stats/compare.{csv,xlsx}` — numbers the page measured, compared across its groups of cells (see *Compare groups* below) |
| POST | `/api/stats/summary.{csv,xlsx}` and `/api/labels/classes` — every measure per group, and a label's class (see *Every measure per group* below; 2.117.0) |
| GET | `/api/neurons/{source}/{id}/morphometrics` — cable length (3-D and in-plane, total and dendritic), longest path from the soma, branch points, tips, fragments, extent; `?soma_fraction=0.8` |
| GET | `/api/neurons/{source}/{id}/ie-ratio` — `ratio`, `inhibitory_fraction`, `n_excitatory`, `n_inhibitory`, and of those `n_inferred` (typed from the linked partner) and `n_assumed`; `n_untagged` postsynapses are in neither count |
| GET | `/api/neurons/{source}/{id}/surface-area` |
| GET | `/api/neurons/{source}/{id}/dendrite-diameter?bin_width=` — `bin_width` 0.05 to 1000 µm (422 outside; the library refuses more than 50,000 bins) |
| GET | `/api/neurons/{source}/{id}/tortuosity?location_a=&location_b=&dim=` |
| GET | `/api/neurons/{source}/{id}/open-ended?include_off_edge=&include_terminal=` |
| GET | `/api/neurons/{source}/{id}/synapse-soma-distance/{type}` |

## Linked neurons

| Method | Path |
|---|---|
| GET | `/api/neurons/{source}/{id}/linked-neurons?order=neuron|type&refresh=&ipl_method=column|normal` |
| GET | `/api/neurons/{source}/{id}/linked-neurons.csv?order=&ipl_method=` |
| GET | `/api/neurons/{source}/{id}/linked-neurons.xlsx?order=&ipl_method=` |

Since 2.91.0 each row carries `ipl_depth_pct` (the synapse's IPL depth, 0 at the
INL and 100 at the GCL, measured along Z (`column`, the default) or along the
layers' normals (`normal`); `null` in a volume with no IPL boundary markers),
the answer says `has_depth` and `ipl_method`, and the files end with an
`IPLDepth_pct` column.

The `getAllLinkedNeurons` table for a loaded neuron: `rows` (partner, synapse
ID, type, label, direction, position in µm), `partners` (synapse counts per
partner and type) and the totals. `order=neuron` is the MATLAB function's
ordering, `order=type` the lab's `getAllLinkedNeurons_sorted` ordering. The
`.csv` and `.xlsx` forms are downloads named `c{id}-{source}-linked-neurons`.
Every request asks Viking for the links and labels; until 2026-11-20 they were
kept with the neuron and on disk, and `refresh=true` re-read those. `refresh`
is accepted and changes nothing. The answer adds three fields:

- `asked_at` (UTC): when Viking was asked.
- `answered_from`: set when Viking could not be reached and some links or
  labels are the last answer it gave (UTC, the oldest one).
- `freshness`: whether Viking has changed the cell, its synapses included,
  since it was loaded, as `GET .../freshness` answers it; `null` when that
  could not be asked.

Each row
also carries the synapse's Viking `tags`, its `tag_status` (`tagged`,
`inferred`, `untagged` or `assumed` for a postsynapse; blank where the Viking
type alone decides), the `suggested_tag` an inferred one is missing, and a
`location_id` of the synapse; the files add them as `Tags`, `TagStatus`,
`SuggestedTag`, `LocationID` after the MATLAB columns.

A postsynapse whose tags do not say what it is becomes, on this server,
the kind of the structure it is linked to (`inferred`) or `UntaggedPost`
(`SBFSEM_UNTAGGED_PSD`: `infer`, the default; `separate`; `assume`, MATLAB's
conventional). The neuron detail's `synapse_counts` give `inferred` and
`assumed` per type.

`live_registration` (`true`/`false`; left out = the server's default, on)
draws the cell where the volume's current section transforms put it
(`sbfsem.io.registration`), as Viking does, instead of at the positions stored
when each annotation was saved. The summary's `live_registration` says whether
it was `applied` (or why not, in `note`), which files it read (`vikingxml`,
`xml_last_modified`) and what moved (`n_moved`, `sections_moved`,
`median_um`/`p95_um`/`max_um`). A `refresh` re-reads the cell's stos files too.

`section_corrections` applies Viking's section correction when the cell is
loaded (`sbfsem.io.corrections`), in a mode: `neighbor` (the residual field,
asked of the service's `CorrectStructures` with no mode on the wire: V2's
NEIGHBOR, 0) or `off`. `true` and `false`, as before the modes, mean `neighbor`
and `off`. `curvefit` (a fit along each traced process) and `all` (the field,
then the fit), which Viking's service ran until it removed the fit as a default
in service 1.5.0 on 2026-10-27, are accepted and read as `neighbor`, so a saved
session or an older caller still loads; the status then says `neighbor`. An
unknown mode is a 422. No request carries any number but 0 or 1. Left out, it is
the server's default for the cell's volume (`default_correction` in
`/api/volumes`): in the web app `neighbor` on every volume; off in a bare
`SbfsemService`. A loaded cell asked for with another
setting is loaded again with it. The summary's `section_correction` says
whether it was asked for (`requested`), in which `mode`, whether it was
`applied` and, if not, why (`note`), the set (`volume_name`, `stos_group`,
`built_utc`), the corrections service's `service_version` that made the answer
(since 2.22.0), and what moved: `n_annotations`; `n_found`, answered for by the
service; `n_trusted`, applied (placed within 20 µm of where the cell has it);
`n_moved`; `median_um`/`p95_um`/`max_um`; and `damaged_z` (since 2.43.0), the
set's damaged sections (`[]` when the volume lists none, `null` when the status
does not say; `/damaged-sections` answers which the cell crosses). In the
`nodes` table, `shift_um` is how far the correction moved an annotation in
X and Y (`null` if it did not move) and `live_shift_um` how far the volume's
current section transforms moved it (`null` if the cell was not drawn through
them or this annotation did not move); both in um, in the section plane (there
is no Z move). They give the annotation's three positions in
this copy of the cell: **stored** (Viking's own) is `xyz_um - live_shift_um -
shift_um`; **registered** (where Viking draws it now, and what Goto Location
takes) is `xyz_um - shift_um`; **corrected** is `xyz_um`; a `null` counts as
zero. (This holds for the Standard transform; a cell loaded with transform
`None` keeps raw pixels in `xyz_um`, and both shifts are `null`.) `live_shift_um`
is rounded to a picometre (1e-6 um). A linked-neurons row's `synapse_shift_um` is the same correction shift
for its synapse annotation.

## Synapse distance

| Method | Path |
|---|---|
| GET | `/api/neurons/{source}/{id}/synapse-distances?reference=&placement=&metric=&group_by=&at=&downstream_only=&min_branch_um=&figures=` |
| GET | `/api/neurons/{source}/{id}/synapse-distances.{fmt}?` (the same parameters) |
| POST | `/api/neurons/{source}/{id}/synapse-distances` (the same, as a JSON body, plus `groups`, `colors`, `show_ungrouped`) |
| POST | `/api/neurons/{source}/{id}/synapse-distances.{fmt}` (the same body) |

How far each synapse of a loaded neuron is from one or more points on it
(`sbfsem.analysis.synapse_distance`; the Analyses tab's Synapse distance card).

- `reference`: the points, separated by commas, one to twelve: `soma` (the
  largest annotation), `first_branch` (the first branch point of the arbor
  holding the most synapses) and Location IDs of the cell's own annotations.
  Default `soma`. A Location ID of another cell, or of none, is a 400. When no
  first branch point is found, it is dropped and `warnings` says so.
- `placement`: `annotation` (default; MATLAB's `getNearestAnnotation`, each
  synapse at the nearest annotation center) or `segment` (on the nearest link
  of the skeleton; the web app's).
- `metric`: the measure the groups and the box plot show: `path` (along the
  skeleton, default), `path_smoothed` (along the skeleton with X and Y
  averaged over 5 annotations either side along unbranched runs; the web
  app's), `radial`
  (straight, in the section plane) or `straight` (straight, 3-D). Every row
  carries all four.
- `group_by`: `type` (default), `partner_class`, `partner`,
  `type_partner_class`, `type_partner` or `group` (named groups, POST only).
  The partner groupings count a synapse once per partner it is linked to.
- `at`: the point the groups and figures are for: `soma`, `first_branch` or a
  Location ID among `reference`; left out, the first.
- `downstream_only` (default `true`): the groups and figures keep only the
  synapses past that point, away from the soma.
- `min_branch_um` (0 to 1000, default 5): the cable each of the first branch
  point's branches must lead to; shorter spurs are passed over.
- `figures` (default `true`): include the two PNGs.

The POST routes take the same parameters as a JSON body, and three more (the
card uses them; without these three the answer is the GET's):

- `groups`: named groups, `[{"name": "SAC", "ids": [19236, 15992]}, ...]`, at
  most 200 groups and 20,000 IDs. Each ID is a Structure ID in the volume: a
  synapse of the cell (that synapse) or a partner cell (every synapse of the
  cell linked to it). Needed by `group_by=group`; with another grouping they
  only add the `groups` field to each row and the Groups sheet to the .xlsx.
- `colors`: `{"group name": "#rrggbb", ...}` (at most 2,000), the color of each
  named group in the figures and the .xlsx; a group not named keeps its
  default.
- `show_ungrouped` (default `false`): with `group_by=group`, a gray
  `(in no group)` box for the synapses in none.

A color that is not `#rrggbb`, an ID that is not positive or more than the
limits is a 400; an ID found on neither is not an error.

The answer: `references` (each point's `kind`, `name`, `location_id`,
`section`, `xyz_um`, `path_from_soma_um`, `note`, and for the first branch
point its `children`: Location ID, cable in µm and synapses of each branch);
`reference_location_id` (the one shown); `groups` (`group`, `n`, `median`,
`q25`, `q75`, `min`, `max`, `mean`, `sd`, in µm); `rows` (one per synapse,
partner and point, with `path_um`, `smoothed_path_um`, `radial_um`,
`straight_um` and `downstream`); the counts `n_synapses`, `n_linked` and
`n_unreachable` (synapses on a piece of the cell not linked to the rest, which
have no path); `positions` (the registration and section correction the
positions are under); `warnings`; `box_png` and `topdown_png` (base64);
`asked_at` and `answered_from`, as for linked neurons (the partners and their
labels are asked of Viking every time). Each group carries its `color`
(`#rrggbb`, the default unless `colors` names it). With `groups`, each row
carries `groups` (the names its synapse is in), and the answer adds
`named_groups` (each group's `name`, `ids`, `synapse_ids`, `partner_ids`,
`not_found`, `synapses`, `before_point`), `ids_not_found`, `n_ungrouped`,
`n_in_several`, `n_before_point` and `show_ungrouped`.

`fmt` is `csv`, `xlsx` (the table, a summary sheet per point and an About
sheet; with `groups`, a Groups sheet and a Colors sheet), `box.png`, `box.pdf`, `box.svg`, `topdown.png`, `topdown.pdf` or
`topdown.svg`; the download is named `c{id}-{source}-synapse-distances` (and
`-box`, `-topdown`). A Viking query that fails is a 502.

Since 2.91.0 the GET forms take `ipl_method=column|normal` and the body an
`ipl_method`: each row carries `ipl_depth_pct`, and the files an
`IPLDepth_pct` column.

Since 2.104.0 the answer carries `tests`: the groups shown compared on the measure
shown, the synapse the unit (`sbfsem.analysis.synapse_distance.distance_tests`),
in the shape `/api/stats/compare` answers (see *Compare groups*), with 2,000
bootstrap resamples. A warning says when a synapse is in two groups (a dyad's two
partners, or a person's groups sharing IDs). The `xlsx` adds a `Tests` sheet per
point.

## Branches

| Method | Path |
|---|---|
| GET | `/api/neurons/{source}/{id}/branches?axon=&sholl_step_um=5&sholl_mode=plane&figures=true&tables=true` |
| GET | `/api/neurons/{source}/{id}/branches.{fmt}` (the same query but `figures` and `tables`): `csv`, `xlsx`, or `sholl`, `topdown` or `lengths` as `.png`, `.pdf` or `.svg` |

The cell's skeleton cut into segments between the soma, branch points and tips,
from the soma's shortest-path tree (`sbfsem.analysis.branches`, 2.95.0).
`axon` lists where the axon starts (Location IDs, commas; at most 50): each and
everything beyond it, away from the soma, is marked and left out of the summary,
Sholl and the field. A start in the soma is a 400; one that is not an annotation
of the cell comes back in `axon_not_found`. `sholl_mode` is `plane` (circles in
the section plane) or `sphere`; `sholl_step_um` is 0.5 to 100. `tables=false`
answers with the summary alone; `figures` adds `sholl_png`, `topdown_png` and
`lengths_png` (base64).

The answer: `summary` (`n_segments`, `n_primary_dendrites`, `n_primary_stubs`,
`primary_diameter_um`, `max_branch_order`, `max_strahler`, the tips by kind,
`mean_tortuosity`, `n_not_reached`, `not_reached_um`, `n_loops`, `sholl_peak`,
`sholl_critical_radius_um`, `sholl_enclosing_radius_um`, `sholl_sum`,
`sholl_ramification_index`, and the soma's and field's numbers); `soma`
(`location_id`, `n_annotations`, `n_sections`, `center_um`, `radius_um`,
`traced`, `major_um`, `minor_um`, `area_um2`, `perimeter_um`, `elongation`,
`orientation_deg`, `height_um`, `volume_um3`); `field` (as `/hull`);
`synapse_fields` (`field`: Inputs, Outputs or a synapse type, `synapses`,
`area_um2`, `equivalent_diameter_um`, `elongation`, `of_dendritic_field_pct`);
`segments` (`segment_id`, `parent_segment_id` (0 at the soma), `primary_id`,
`order`, `strahler`, `start_location_id`, `end_location_id`, `end_kind`
(`branch`, `Terminal`, `OffEdge`, `open` or `loop`), `annotations`, `length_um`,
`length_xy_um`, `chord_um`, `chord_xy_um`, `tortuosity` (in the plane),
`tortuosity_3d`, `mean_diameter_um`, `start_path_um`, `axon`); `primaries`
(`primary_id`, `soma_location_id`, `first_location_id`, `diameter_um` (the median
0.5 to 1.5 µm past the soma), `samples`, `annotations_in_window`, `segments`,
`tips`, `cable_um`, `max_order`, `stub`, `axon`); `by_order`; `sholl`
(`radius_um`, `intersections`). A number that cannot be had (a NaN) is `null`.

The summary also carries `dendritic_cable_um`, `input_density_per_um` and
`output_density_per_um` (2.97.0): the cell's inputs and outputs on its dendrites,
each placed on the nearest link, over the dendritic cable (the axon left out).

## Synapse density and direction

| Method | Path |
|---|---|
| GET | `/api/neurons/{source}/{id}/density?side=input&group_by=class&ipl_method=&axon=&placement=segment&step_um=5&depth_step_pct=5&map_bin_um=5&map_smoothing=1&map_group=&direction_from=cell&angle_bin_deg=30&min_soma_um=5&figures=true` |
| POST | `/api/neurons/{source}/{id}/density` (a JSON body: the same, and the composition's `label_map`, `groups` and `colors`) |
| GET, POST | `/api/neurons/{source}/{id}/density.{fmt}`: `csv` (the density table), `synapses.csv` (each synapse's group, region, path distance, IPL depth and angle), `xlsx` (every table and the definitions), or `distance`, `depth`, `map` or `polar` as `.png`, `.pdf` or `.svg` |

Synapses per µm of dendrite, and each synapse's direction from a soma
(`sbfsem.analysis.density`, 2.97.0; the analysis plan's A2 and A6). Synapses are
grouped as on the Input composition card (`side`, `group_by`, `label_map`,
`groups`). A synapse is placed on the nearest link of the cell (`placement=segment`;
`annotation` places it on the nearest annotation, the library's default) and counted
on the soma, the axon (`axon`, as `/branches`) or the dendrites; the density is
the dendrites' count over the dendritic cable. By partner class, label or cell it
counts contacts (a synapse once per partner); by type or stratum, synapses.

- `by_distance`: per `step_um` bin of path distance from the soma (along the
  soma's shortest-path tree), the cable in the bin and each group's count and
  per-µm density. Cable the tree does not reach is left out.
- `by_depth`: the same per `depth_step_pct` bin of IPL depth (`ipl_method`);
  `has_depth` is false for a volume with no IPL boundaries.
- `map_png`: the dendritic cable and one group's synapses (`map_group`) in
  `map_bin_um` bins seen from above, smoothed (Eilers and Goeman 2004, with
  `map_smoothing` as λ; 0 is none); at most 400 bins a side.
- `directions`: per group, the Rayleigh test of the angles (0° along +X,
  counterclockwise): `n`, `mean_angle_deg`, `r`, `z`, `p` (CircStat's
  approximation), `angular_deviation_deg`. `direction_from=cell` measures from the
  cell's soma; `cable_mean_angle_deg` and `cable_r` are then the dendrites' own
  directions, weighted by length: the synapses spread evenly along a field not
  centered on the soma lean the same way, so compare the two.
  `direction_from=partner` measures from each partner's soma, which needs the
  partner loaded (`partners_missing`) and a soma at least `min_soma_um` across
  (`partners_without_soma`: partner pieces that are only dendrite); each group
  lists its own.
- `angle_bin_deg` must divide 360 (a 400 otherwise).

`cable` is `dendritic_um`, `axon_um`, `soma_um`, `whole_um` and `not_reached_um`;
`groups` is `group`, `identified`, `count`, `dendrite`, `soma`, `axon`,
`per_um`, `per_100um` and `per_um_whole_cable` (every synapse over every µm), with
the `All synapses` row last. The downloads are named
`c{id}-{source}-{side}-density[-kind].{ext}`.

## Input composition

| Method | Path |
|---|---|
| GET | `/api/neurons/{source}/{id}/composition?group_by=&ipl_method=` |
| POST | `/api/neurons/{source}/{id}/composition` (a JSON body: `group_by`, `ipl_method`, `label_map`, `groups`, `colors`) |
| GET, POST | `/api/neurons/{source}/{id}/composition.{fmt}` (the same; `side` and `share` for a figure) |
| POST | `/api/composition/cells` (`cells: [{source, id, copy?}]`, `side`, `group_by`, `ipl_method`, `share`, `label_maps`, `colors`) |
| POST | `/api/composition/cells.{csv,xlsx}` (the same body) |

What a loaded cell's synapses connect to (`sbfsem.analysis.composition`, 2.91.0),
for each side: `input` (the …Post types), `output` (the …Pre types), `other`
(gap junctions, touches, desmosomes) and `glial` (2.163.0: glial contacts, a
link to or from a Glial Adjacency, which is on no other side; a linked-neurons
row's `direction` says `glial`). `group_by` is `class` (the partner's class
read from its label: GC, AC, BC, HC or PR, or the class `label_map` gives the
label; the default), `label`, `partner`, `type`, `stratum` (S1 to S5 at the
synapse's IPL depth, 20 % each from the INL) or `group` (the person's `groups`,
`[{name, ids}]`, each ID a synapse or a partner cell of this cell, as in the
Synapse distance body). A synapse counts once per partner it is linked to (a
*contact*: a ribbon dyad onto two cells is two) under `class`, `label`,
`partner` and `group`, and once under `type` and `stratum`.

The answer: `sides` (each with `unit` (`contact` or `synapse`), `n_contacts`,
`n_synapses`, `n_linked`, `n_unlinked`, `n_partners`, `n_identified`, `n_total`
and `groups`), `labels` (every partner label with `from_words` (the class its
words name), `mapped` (the class the map gives it, or `null`), `counted`,
`contacts` and `partners`), `has_depth`, `ipl_method`, `ids_not_found` (of
`groups`), and `asked_at`, `answered_from` and `labels_missing` as for linked
neurons. Each group has `group`, `identified`, `contacts`, `synapses`,
`partners`, `share_pct` (of every contact or synapse on the side),
`share_of_identified_pct` (of those in a known group; `null` for the unknown
groups `(unclassified)`, `(no label)`, `(not linked)`, `(in no group)`,
`(outside the IPL)` and `(no depth)`), `partner_id` and `partner_label` (under
`partner`), `color` and `by_type`. A `label_map` naming one of the unknown
groups as a class is a 422; at most 2,000 labels.

`fmt` is `csv` (every side's groups, a `Side` column), `xlsx` (Inputs, Outputs,
Other contacts, Glial contacts, By type, Contacts (each synapse and partner with its class,
depth and stratum), Label map and About sheets), or `bar.png`, `bar.svg`,
`bar.pdf`, `pie.png`, `pie.svg`, `pie.pdf` (one `side`, `share` `Share_pct` or
`ShareOfIdentified_pct`). The downloads are named `c{id}-{source}-composition`
and `c{id}-{source}-{side}-composition-{bar,pie}`.

`/api/composition/cells` compares up to 50 loaded cells by `class`, `label`,
`type` or `stratum`, each volume's cells under its own label map in
`label_maps`, each cell answered from its `copy` (the summary's `copy_tag`):
`cells` (each with `label`, `n_total` and `n_identified`, or the `error` it was
left out for), `rows` (each group's `values` per cell, `cells`, `mean_pct`,
`sd_pct` (n − 1), `median_pct` and `pooled_pct`, every cell's count together),
`unit` and `share`. Since 2.104.0, with two or more cells it carries `test`:
whether the cells' counts split differently across the groups
(`composition.compare_test`; the identified groups only under
`ShareOfIdentified_pct`). A 2 × 2 table gets Fisher's exact test; a larger one
χ², its p taken from 10,000 random tables with the same margins when an expected
count is under 5. Its fields: `test`, `statistic_name`, `statistic`, `df`, `p`,
`effect_name` (Cramér's V), `effect_size`, `odds_ratio` (2 × 2), `n`,
`min_expected`, `n_low_expected`, `n_tables`, `rows` (the cells), `columns` (the
groups), `unit`, `identified_only` and `note`. The xlsx's About sheet states it.

## Compare groups

| Method | Path |
|---|---|
| POST | `/api/stats/compare` |
| POST | `/api/stats/compare.{csv,xlsx}` (the same body; `?table=tests` or `summary` for the csv) |

This compares numbers the page already measured across groups of cells
(`sbfsem.analysis.compare_stats`, 2.104.0); the Loaded cells card's Compare groups
drawer sends them. The route reads no cell and no volume.

The body: `measures` (1 to 64), each a `name` (units in it, as the Loaded cells
.csv names its columns) and `groups` (1 to 30), each with a `name`, its `values`
(numbers or `null`) and, optionally, `members` naming the values one by one (a
cell with its volume, `c5035 (Inferior Monkey)`). The body also takes `unit`
(`cell`, the default, or `synapse`), `n_boot` (100 to 20,000, default 10,000),
`ci` (50 to under 100, default 95) and `seed` (default 0). It may hold at most
10,000 values in all. A measure or group named twice is a 400.

The answer:

- `summary`: one row per measure and group, with `n`, `mean`, `sd`, `sem`,
  `cv_pct`, `median`, `q1`, `q3`, `iqr`, `min`, `max`, `mean_ci_low`/`high`,
  `median_ci_low`/`high` and `members` (the cells with a value).
- `tests`: one row per measure, comparison and test. For each pair of groups:
  - Mann–Whitney U, with Cliff's δ and the difference of medians;
  - Welch's t, with Hedges' g and the difference of means;
  - Kolmogorov–Smirnov, whose D is its own effect size.

  With three or more groups, Kruskal–Wallis with ε² comes first; above 8 groups,
  only Kruskal–Wallis is run. Each row has `statistic`, `df`, `p` and `p_holm`:
  Holm's correction across the table, each test a family of its own. Differences
  and effects are A minus B.
- `warnings`: groups under 3 values, which get no interval, and groups with one
  value or none.
- `about`: what each test, effect size and interval is.
- `unit`, `n_boot`, `ci` and `seed`.

Intervals are percentile bootstraps, each group resampled on its own from the
seed, so the same body gives the same answer. A value that is `null` or not
finite is left out, and so is its member.

`csv` is one table (`tests` by default, or `summary`), named
`compare-groups-{table}.csv`. `xlsx` holds both, plus an About sheet, as
`compare-groups.xlsx`.

## Every measure per group

| Method | Path |
|---|---|
| POST | `/api/stats/summary.{csv,xlsx}` (`?table=by_group`, `summary` or `cells` for the csv) |
| POST | `/api/labels/classes` |

2.117.0 (the analysis plan's C2): every measure of the loaded cells described per
group (`sbfsem.analysis.groups`), from numbers the page measured. The Loaded cells
card's Compare groups drawer sends them as *Summary .xlsx* and *By group .csv*.

The body: `group_by` (`mine`, `label`, `volume` or `class`; it only names the
grouping on the About sheet), `measures` (1 to 400, each `name`, `label` and
`family`), and `cells` (1 to 2,000). Each cell has:

- `volume`, the API name (an ID is numbered per volume, and each volume is
  checked as the composition comparison checks it);
- `id`, `label`, and `group` (blank: in no group);
- `values`, a measure's name to a number or `null`.

A value that is missing or not a finite number is left out of that measure's n.
The tables:

- **by_group**: a row per group with `Cells`, `Volumes`, and each measure's mean,
  SD, CV % and n.
- **summary**: a row per measure and group with `n`, `Mean`, `SD` (n − 1), `SEM`,
  `CV_pct`, `Median`, `Q1`, `Q3`, `Min`, `Max` and the `Cells`.
- **cells**: a row per cell, `Volume` first.

`xlsx` holds the three and an About sheet, which adds each volume's retina position
when it has one. Groups sort as a reader would: *Type 2* before *Type 10*.

`POST /api/labels/classes` takes `labels` (`{volume: [label, …]}`, at most 5,000) and
`label_maps` (`{volume: {label: class}}`, the Input composition card's). It answers
`classes`: `{volume: {label: class}}`. A label the volume's map names gets the map's
class, matched with spacing collapsed and case ignored. Otherwise it gets the class its
words name (`GC`, `AC`, `BC`, `HC`, `PR`), `(unclassified)` or `(no label)`. Viking is
not asked.

## Reciprocal synapses

| Method | Path |
|---|---|
| GET | `/api/neurons/{source}/{id}/reciprocal-synapses?search_radius_um=0.5` |

The cell's outputs onto a partner with an input from that partner within
`search_radius_um` (0 to 10, default 0.5, after Tsukamoto & Omi 2016;
MATLAB's `ReciprocalSynapses`), 2.91.0: `pairs` (each `partner_id`,
`partner_label`, `output_synapse_id`, `output_type`, `output_location_id`,
`input_synapse_id`, `input_type`, `input_location_id`, `distance_um`, the least
distance between the two synapses' annotations), `partners_both_ways` (the
partners the cell both gives synapses to and takes them from, at any distance),
`n_reciprocal_partners`, `asked_at` and `answered_from`.

## Saved workspaces

Named JSON documents on the server, in one level of user-named folders: what
Save and Open in the viewer write and read. Shared by everyone signed in, and
not tied to a volume.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/saves` | every folder: `name`, `bytes`, `modified`, `files` |
| POST | `/api/saves` | body `{"name": ...}`: create a folder (201); 400 if it exists or the name is not allowed |
| GET | `/api/saves/{folder}` | the documents in a folder: `name`, `bytes`, `modified` |
| DELETE | `/api/saves/{folder}` | remove an empty folder (204) |
| GET | `/api/saves/{folder}/{name}` | the document; 400 if it is no longer readable JSON |
| PUT | `/api/saves/{folder}/{name}` | write the body as the document (any JSON object), replacing the one of that name, through a temporary file of its own so a reader sees the old or the new |
| DELETE | `/api/saves/{folder}/{name}` | remove the document (204) |
| GET | `/api/store?path=` | 2.98.0: one folder of the saves, folders nesting up to 8 deep (`path` `a/b`; empty: the top): `{"path", "folders": [...], "files": [...]}`, each with `name`, `kind` (`folder`, `workspace`, `compare`), `bytes`, `created`, `modified`, `by` (who made it, since 2.98.0), and for a folder `files` and `folders` |
| POST | `/api/store/folders` | `{"path", "name"}` as `application/json`: a folder in a folder (201) |
| DELETE | `/api/store/folders?path=` | an empty folder (204) |
| GET | `/api/store/file?path=&name=&kind=` | a workspace's JSON (`kind=workspace`, the default) or a Render compare's bytes (`kind=compare`, `application/octet-stream`, as `comparefile.js` writes them) |
| PUT | `/api/store/file?path=&name=&kind=` | a workspace as `application/json` (at most 5 MB, 200 MB in all), or a Render compare as `application/octet-stream` (at most 256 MB, 20 GB in all, never leaving the disk under 10 GB free; refused, 400, when it is not one); 507 when it does not fit. nginx lets 256 MB through on this route only |
| DELETE | `/api/store/file?path=&name=&kind=` | a document (204) |
| GET | `/api/inbox` | 2.98.0: what was sent to the caller, newest first (`id`, `sender`, `kind`, `name`, `note`, `sent`, `opened`, `bytes`), and `me`; asking puts the caller in the Send list. With no sign-in configured everyone is `local`; a caller with none on a server with sign-in has no inbox (`me: null`) |
| GET | `/api/inbox/people` | the names Send offers: everyone who has opened the site since 2.98.0, and the built-in accounts |
| POST | `/api/inbox/send` | `{"path", "name", "kind", "to": [names], "note"}` as `application/json`, signed in: a copy of the saved document for each name (at most 20; 100 waiting per person; a note of 500 characters); all or none |
| GET | `/api/inbox/{id}/file` | the item as it was sent; only to its recipient |
| POST | `/api/inbox/{id}/opened` | mark it opened (`application/json`) |
| DELETE | `/api/inbox/{id}` | let it go (204); an item is otherwise kept 90 days |
| GET | `/api/personal` | 2.119.0: the caller's own named renders, saved Looks and (2.125.0) Remembered renders, `{"me", "items": {"named-renders": {"value", "rev", "updated"}, "looks": {...}, "cell-renders": {...}}}`; `value` is the page's own document (an object of cells, a list of looks), rev 0 when none is kept. A caller with none on a server with sign-in gets `{"me": null, "items": {}}` |
| PUT | `/api/personal/{kind}` | `{"value", "rev"}` as `application/json`, signed in: keep `value` (`named-renders` and `cell-renders`: an object; `looks`: a list; at most 4 MB) made on revision `rev`; `{"rev", "updated"}`, or 409 with `current` (`{"value", "rev", "updated"}`) when another page wrote since, 507 past the limit or with the disk nearly full |

A name is letters, digits, spaces, dots, dashes and underscores, starts with a
letter or digit and is at most 63 characters (400 otherwise; nothing can name a
path outside the save directory). The limits are 5 MB a document, 100 folders,
200 documents a folder and 200 MB in all (507). The 5 MB is checked twice: on
the request body as sent, from its declared length and before any of it is
parsed, and on the size the store writes (it re-encodes with an indent). So a
body that is pretty-printed or padded with whitespace past 5 MB is refused
though the store would keep it under, and a compact body under 5 MB can still be
refused for what it stores as; send compact JSON, as the viewer does.

## Connectivity (Graffinity)

| Method | Path |
|---|---|
| POST | `/api/connectivity/query` |
| GET | `/api/connectivity/{source}/graph` |

The query body:

```json
{"source": "i", "hops": 2, "min_hops": 2, "direction": "upstream",
 "start_ids": [1178], "start_pattern": null,
 "node_patterns": ["", "", ""], "edge_patterns": ["", ""],
 "max_paths": 20000, "max_frontier": 300, "allow_repeats": false,
 "input_shares": true, "refresh": false}
```

`start_ids` or `start_pattern` names the anchors — the starts of a
`downstream` query, the ends of an `upstream` one. `node_patterns` has
`hops + 1` whole-string regular expressions over labels (position 0 is the
first node of every path, position `hops` the last) and `edge_patterns`
`hops` over synapse-type names; empty means anything. `min_hops < hops`
keeps shorter paths that reach a matching end. Paths are simple unless
`allow_repeats` is true.

The answer holds `paths` (`[n0, e0, n1, e1, …]`: neuron IDs at even
positions, indices into `edges` at odd ones), `nodes` (label and type of
every neuron touched), `edges` (source, target, type, synapse count and the
child structure IDs of each synapse), `matrix` (rows, cols and the path
indices per cell), `node_table` (one row per intermediate neuron with path
indices per `"length:position"` column), and the search's bookkeeping:
`n_paths`, `truncated`, `frontier_capped`, `expanded`, `unexpanded`,
`seconds`, and the size of the link graph the query fetched.

Since 2.112.0 (the analysis plan's B5) each edge has `chemical` (a `…Pre` type,
so the hop is a synapse onto its target) and each node `inputs`: the chemical
synapses it receives from linked partners, or `null` when its links were not
fetched. With `input_shares` (default true) the query fetches the links of every
cell a path arrives at, the ends of a downstream query included, up to
`max_frontier` more; `inputs_unknown` counts those left without, and
`input_shares` says whether it was asked. A hop's input share is its edge's
`n_synapses` over its target's `inputs`, and a path's strength the product of
its edges' `n_synapses` (Tsukamoto and Omi 2016, PubMed 27833534); the page
computes both from these fields, and `sbfsem.network.paths` has `path_strength`,
`input_shares` and the `strength` cell metric. Every query
starts its own graph and asks Viking for all of it: a link made or a cell
labeled in Viking is in the next query. Until 2026-11-20 a volume's graph was
kept from query to query and only `refresh` started it again. `refresh` is
still accepted and changes nothing. Each hop costs two batched Viking
requests; a bad pattern is a 400, a Viking failure a 502.

## Connectivity by type

| Method | Path |
|---|---|
| POST | `/api/connectivity/types` |
| POST | `/api/connectivity/types/tables` |
| POST | `/api/connectivity/types/tables.{csv,xlsx}` |

2.107.0 (the analysis plan's B1 to B3): the loaded cells of one volume and their
partners, grouped. The first route asks Viking; the other two count again from
what the first answered, so a page moving its threshold asks Viking nothing.

```json
{"source": "i", "cells": [{"id": 4555}, {"id": 8232, "copy": "neighbor.1"}],
 "group_by": "class", "label_map": {"sON BC": "BC"},
 "threshold": 1, "shared_side": "input", "shared_group": "", "shared_min_cells": 2}
```

`cells` (1 to 200) are the loaded cells, each with the copy it is drawn from.
`group_by` is `class` (the class a label's words name, or the one `label_map`
gives it: the Input composition card's label map) or `label` (each label as
written). A **connection** is a presynaptic and a postsynaptic cell with at least
one chemical synapse between them (the `…Pre` and `…Post` types; gap junctions,
touches and desmosomes are left out), one of them loaded. Its synapses are
counted as contacts on the target when the target is loaded, else on the source
(`counted_on` `post` or `pre`). A cell's synapses onto itself are no connection
(`autapses` on its row).

The answer holds:

- `cells`: each loaded cell's `label`, `group`, `inputs`, `inputs_linked`,
  `outputs`, `outputs_linked`, `autapses`, and an `error` when it could not be read
  (it is then left out);
- `connections`: `pre_id`, `pre_label`, `pre_group`, `pre_loaded`, the same for
  `post`, `synapses`, `counted_on`, `types` (e.g. `Ribbon input 3`), `post_inputs`
  and `input_fraction` (the synapses over every input synapse of a loaded target);
- `tables`, at `threshold` synapses a connection:
  - `groups`, in order: the loaded cells' groups first, then by synapses, unknown last;
  - `pairs`, one per presynaptic and postsynaptic group: `connections`, `synapses`,
    `synapses_per_connection_mean`, `_sd`, `_median` and `_max`, `pairs_tested` and
    `pairs_connected` (ordered pairs of distinct loaded cells) and
    `connection_probability`, `input_fraction_mean`, `_sd`, `_n` (over the loaded
    targets of the group; the denominator stays every input at any threshold),
    `convergence_mean`, `_sd`, `_n` (presynaptic cells per loaded target, zeros
    included) and `divergence_*` (targets per loaded presynaptic cell). A pair is
    listed when it has a connection at threshold 1, or when both groups hold a
    loaded cell, so the rows stay as the threshold moves;
  - `shared`: the partners on `shared_side` of at least `shared_min_cells` loaded
    cells (`1`: every partner), of `shared_group` if named, with `shared_by`,
    `synapses` and `counts` (one per loaded cell, in `cells`' order);
  - `partners`: every partner on that side, pooled: `n`, `shared` (with two or more
    loaded cells), and each one's synapses with the loaded cells together
    (`synapses_mean`, `_sd`, `_median`, `_max`), the number a paper pooling a few
    cells reports;
  - `jaccard`: each pair of loaded cells' partners on that side: `shared`,
    `partners_a`, `partners_b`, `union`, `jaccard` (`null` when neither has one);
  - `max_synapses`, the most any connection has;
- `asked_at`, `answered_from` (an older answer when Viking could not be reached)
  and `labels_missing`.

`/tables` takes `{"source", "group_by", "cells", "connections"}` as the first answer
gave them, with the threshold and shared options, and returns `tables`. Every
connection must touch a cell in `cells` (else 400), up to 50,000. `.csv` is one
table, `table` `pairs` (default), `connections` (at the threshold), `shared`,
`jaccard` or `cells`, named `{source}-type-connectivity-{threshold}-{table}.csv`;
`.xlsx` holds them all with an About sheet, as
`{source}-type-connectivity-{threshold}.xlsx`. Each table starts with a
`Volume` column. The library is `sbfsem.network.type_connectivity`.

## Gap-junction coupling

| Method | Path |
|---|---|
| POST | `/api/connectivity/coupling` |
| POST | `/api/connectivity/coupling.{xlsx,net}` |

2.112.0 (the analysis plan's B6): the gap-junction partners of the loaded cells
of one volume, and the undirected coupling graph they make.

```json
{"source": "r", "cells": [{"id": 476}, {"id": 514}], "group_by": "class",
 "label_map": {"GAC Aii": "AII"}}
```

`cells` (1 to 200), `group_by` and `label_map` are as for Connectivity by type.
A gap junction is one `GapJunction` link between a structure of each cell,
counted once though both list it. The answer holds `columns` (each table's
columns, in order) and four tables of rows under those names:

- `cells`: `CellID`, `Label`, `Group`, `Annotated` (the cell's gap junctions),
  `Linked`, `Partners`, `GapJunctions` (with them), `SameGroupPartners`,
  `SameGroupGapJunctions`, `Self` (linked to the cell itself) and `Cluster`;
- `pairs`: one per coupled pair, a loaded cell first: `CellA`, `LabelA`,
  `GroupA`, `LoadedA`, the same for `B`, `GapJunctions`, `SameGroup` (one
  identified group) and `Structures` (the child structure IDs);
- `groups`: one per loaded group and partner group: `Cells`, `CoupledCells`,
  `Partners_mean`/`_sd`, `GapJunctions_mean`/`_sd`, `PerPair_mean`/`_sd`/`_max`,
  and `PairsTested`, `PairsCoupled` and `CouplingProbability` between loaded
  cells (`null` when no pair of loaded cells can be tested);
- `clusters`: the connected components of the coupling graph that hold a loaded
  cell: `Cluster`, `Cells`, `Loaded`, `GapJunctions`, `LoadedIDs` and `Groups`;

with `missing` (cells that could not be read, each with its `error`), `asked_at`,
`answered_from` and `labels_missing`. `.xlsx` holds the four tables, each
starting with a `Volume` column, and an About sheet, as
`{source}-coupling-{n}-cells.xlsx`; `.net` is the coupling graph in Pajek's
format, one undirected `*Edges` line per pair weighted by its gap junctions.
Another format is a 400. The library is `sbfsem.network.coupling`
(`coupling`, `coupling_graph`, `coupling_to_xlsx`, `pajek_text`).

## Motifs

| Method | Path |
|---|---|
| POST | `/api/connectivity/motifs` |
| POST | `/api/connectivity/motifs/tables` |
| POST | `/api/connectivity/motifs/tables.xlsx` |

2.115.0 (the analysis plan's B4): the wiring among the loaded cells of one volume,
compared with random networks.

```json
{"source": "r", "cells": [{"id": 476}, {"id": 514}, {"id": 518}], "group_by": "class",
 "threshold": 1, "null": "swap", "samples": 1000, "seed": 0, "min_linked": 0.5, "force": false}
```

`cells`, `group_by` and `label_map` are as for Connectivity by type. A
connection is an ordered pair with `threshold` chemical synapses or more (1 to
1000). `null` is `swap` (each random network swaps the targets of two
connections whose targets share a group, ten swaps per connection: every loaded
cell keeps its connections in and out, and each connection the groups at its
ends; Milo et al. 2002) or `pairs` (each ordered pair of loaded cells connected
with the rate of its two groups; Song et al. 2005). `samples` is 1 to 10,000;
fewer are drawn when the triples of loaded cells times the samples would pass
100 million (`samples` says how many were). The comparison is drawn when three
cells or more are loaded, they have a connection among them, and every one has
`min_linked` (0 to 1) of its synapses linked to a partner; `force` draws it with
two cells and a connection. `ready`, `why` and `compared` say which.

The answer holds `columns` and these tables:

- `motifs`: `Motif` (`connections`, `reciprocal`, `one-way`, then the 16 triad
  codes of Holland and Leinhardt's census, `003` to `300`), `Name`, `Pattern`
  (`a→b, b→c, a→c`), `Observed`, `NullMean`, `NullSD`, `Ratio`, `Z`, `PHigh`
  and `PLow` (the share of random networks at least as many, or as few, with
  one added to both counts), `P` (twice the smaller, at most 1) and `PHolm`
  (Holm across the rows); the null's columns are `null` when not compared;
- `cells`: `CellID`, `Label`, `Group`, `Synapses` and `SynapsesLinked` (both
  sides, gap junctions left out), `Linked`, `FromLoaded`, `OntoLoaded`,
  `Partners` and `ReciprocalPartners` (loaded or not);
- `feed_forward`: each ordered triple of loaded cells with A→B, B→C and A→C:
  each cell's ID, label and group, `SynapsesAB`, `SynapsesBC`, `SynapsesAC`,
  and `Triad` (its census code); `feed_forward_groups`: by the three groups,
  `FeedForward` and `Exact` (030T: no other connection among them);
- `reciprocal`: each pair of a loaded cell and any partner with a connection
  each way, `SynapsesAB`, `SynapsesBA`, `TypesAB`, `TypesBA`;
  `reciprocity`: by group pair, `ConnectedPairs`, `ReciprocalPairs`,
  `Reciprocity`;
- `synapse_partners`: each loaded cell's output synapses by name: `Synapses`,
  `Unlinked`, `OnePartner`, `TwoPartners`, `ThreePartners`, `FourOrMore`,
  `PartnersMean`; `partner_sets`: the groups of each synapse's partners
  together (`AC + AC`), `PartnersOfSynapse`, `Synapses`, `Share`;
- `connections`: every connection that touches a loaded cell, at any threshold
  (Connectivity by type's connection columns);

with `missing`, `asked_at`, `answered_from`, `labels_missing` and `seconds`.
`/motifs/tables` takes `cells` and `connections` as an answer gave them, with
`group_by`, `threshold`, `null`, `samples`, `seed`, `min_linked` and `force`,
and counts again without asking Viking (the output synapses' tables come back
empty: they do not change). `/motifs/tables.xlsx` is the same as a workbook,
each table starting with a `Volume` column, and an About sheet, as
`{source}-motifs-{n}-cells-{threshold}.xlsx`; send `synapse_partners` and
`partner_sets` from the first answer to include them. Rows that do not fit the
cells (a connection that touches none of them, a cell twice) are a 400. The
library is `sbfsem.network.motifs` (`motifs`, `motif_tables`,
`tables_from_rows`, `triad_census`, `null_samples`, `motifs_to_xlsx`).

## Volume Query

| Method | Path |
|---|---|
| GET | `/api/volume-query/columns` |
| POST | `/api/volume-query-job` |
| GET | `/api/volume-query-files/{job_id}/{name}` |
| POST | `/api/volume-query/survey-job` |
| GET | `/api/cell-marks/{source}` |
| PUT | `/api/cell-marks/{source}/{neuron_id}` |
| POST | `/api/volume-query-jobs/{job_id}/rescore` |

2.183.0 (Settings → Volume Query; the Advanced Find tab since 2.190.0): every top-level structure of one or more Viking
volumes as a row of measures, and the rows a query finds
(`sbfsem.analysis.volume_query`). `columns` lists every column (`key`, `label`,
`kind`: `num`, `int`, `text`, `date`, `bool` or `cat`, `group`, `unit`, `help`,
`shown`), the score's formula (`score_text`), the label matching modes and the most
rows a query returns.

```json
{"sources": ["RC1", "NeitzInferiorMonkey"],
 "query": {"ranges": {"ClosedCurve_pct": [95, null]}, "label": {"text": "cone", "mode": "contains"}},
 "columns": ["Label", "Score", "ClosedCurve_pct"], "rebuild": false}
```

Every field of `query` is optional (`{}` lists every cell): `types` (Viking type IDs,
default `[1]`, `[]` for all), `ids`, `label` and `notes` (`{text, mode, negate, case}`,
mode `contains`, `exact`, `words`, `regex`, `labeled` or `unlabeled`), `annotator`,
`ranges` and `percentiles` (`{column: [min, max]}`, either null; dates as ISO text;
percentiles within each volume), `choices` (`{column: [values]}` for Volume, Type,
Edge, Region, SomaLayer, HasSoma and Verified), `edge_margin_um` (2), `sort`
(`[{column, desc}]`, default Score then Annotations, highest first) and `limit`. A
column, mode or pattern that does not exist is a 400 before any job; a webKnossos
volume is a 400; a volume the signed-in Viking user may not open is a 403. `columns`
picks the columns of `cells.csv` and the xlsx's Cells sheet (all when left out; the
volume and the ID always). `rebuild` builds the tables again whatever Viking says.
`"measure": true` (2.184.0) is Measure exactly first: the cells the query finds that are not
measured yet (Viking type Cell), the first 500 in the query's order, loaded two at a time as the
volume's defaults draw them (`SbfsemService._drawn_unshared`) and measured
(`volume_query.measure_cell`: tips by how they end, the exact score, cable length, the skeleton
check's loops, jumps, hairpins and spikes, the arbor's IPL depth and spread, the field's area).
Each is kept on the server while the cell's last edit and annotation count and the volume's
registration and correction settings hold; every query adds the measured columns of the cells
measured (blank for the rest).

`near` (2.190.0, Advanced Find's *Near a cell*) is `{"source", "id", "within_um", "in",
"soma", "field", "field_margin_um"}`: the cells near a reference cell of one volume. A query
with `near` searches that volume only, whatever `sources` names (so a volume the signed-in
user may not open is a 403 there too), leaves the reference out and sorts by `Distance_um`
unless `sort` says otherwise. Each cell is placed by its soma, its widest annotation when 5 µm
across or more (`volume_query.somata_of`), through the volume's current registration when its
default is live (`SbfsemService._volume_place_somata`; no section correction), else at the
stored `VolumeX`/`VolumeY`. `in` is `xy` (across the retina, default) or `3d`. `soma` (default
true) with `within_um` keeps the somata that near the reference's soma; `field` keeps the
somata inside the reference's field (its `branches.field_shape` hull, drawn with the volume's
registration and no correction), or within `field_margin_um` outside it (negative: inside by
that much). Both asked, both must hold. A reference not in the table, without a soma (when a
soma distance is asked) or without a field (when the field is) is a 400. The columns of group
*Near cell* are added to every row: `Distance_um` (as asked), `DistanceXY_um`,
`Distance3D_um`, `NearRank` (1 the nearest, over the whole volume), `InField` (null unless
`field`), `FieldGap_um` (negative inside), `DepthFromRef_pct` (IPL depth difference), and
`WithRef`, `FromRef`, `ToRef`, `GapWithRef` (synapses and gap junctions with the reference,
from `survey.partners`, glial contacts left out). Each volume of the answer carries
`near: {"id", "frame", "has_soma", "has_field", "no_soma"}`.

`"closest": true` with `"closest_um"` (2.191.0, 0 to 100) adds closest approach: every
top-level structure with an annotation within `closest_um` of one of the reference's, edge to
edge, each annotation a disc in its section (`volume_query.closest_approach`), across the retina
or in 3-D as `in` says. The annotations are asked of Viking in tiles around the reference's own
(`volume_query.reach_boxes`, `ODataClient.locations_in_boxes`, three boxes a query) and placed as
the somata are; the answer is kept while the volume's fingerprint and settings hold. It fills
`Closest_um`, `ClosestRank`, `ClosestLocation` and `ClosestRefLocation` (blank past `closest_um`),
keeps the rows within `closest_um`, and sorts by `Closest_um`, then `Distance_um`, unless `sort`
says otherwise; `near.closest` in each volume's answer is `{"within_um", "in_3d", "structures",
"boxes", "annotations", "seconds", "frame", "kept"}`. A reference without annotations is a 400, and so is a search that would ask for more than
`CLOSEST_MAX_ANNOTATIONS` (a million) annotations.

`"complete": true` (2.212.0, Advanced Find's *Mostly complete cells*) keeps the cells likely to be
whole (`volume_query.complete_mask`, words in `COMPLETE_TEXT`) and sorts by `Likely_pct`, then
`CellVolume_um3`, then `Annotations`, unless `sort` says otherwise. It cannot be sent with `near`
(a 400). Every row has `Likely_pct` (0 to 100) and `RankedBy`, which says how its volume ranked it:
`Viking annotations` or `webKnossos cell survey`.
- A Viking row: `Likely_pct` is its `Score`. The row passes with a soma, a score of at least 80, at most
  2 `Pieces` and at least 100 annotations.
- A webKnossos row: `Likely_pct` is the cell survey's whole-cell score (`segment_survey.whole_score`,
  words in `segmentation.survey` of `columns`), with `Cut_pct` and `CoreSpan_um` beside it. The row
  passes with one soma, a score of at least 80 and a core spanning at most 25 µm. With `complete`, a
  webKnossos volume lists every row of its survey (not only its traced cells and the IDs named).
- `columns` gives the two sources' rules as `complete_text` and `segmentation.complete`.

`POST /api/volume-query/survey-job` with `{"source"}` makes a webKnossos volume's cell survey
(2.212.0; `WebKnossosClient.survey`, `sbfsem.analysis.segment_survey`). It reads the whole
segmentation once:
- at the finest resolution whose box fits in `SURVEY_MAX_VOXELS` (100 million);
- as raw supervoxels, since webKnossos applies no mapping at 32-32-4 or coarser;
- mapped through `agglomeratesForSegments`, a million IDs a request.

It measures each agglomerate of 50 µm³ or more. The job (kind `cell-survey`, stoppable) waits on the
build gate for `segment_survey.survey_peak_mb` (2,767 MB for WkPrimateRetina, which took 2,617 MB).
Its result is the survey's `about`: `{"mag", "voxel_nm", "mapping", "voxels", "segments", "rows",
"soma", "read_s", "map_s", "seconds", "version", "made", "dataset"}`.

**Marks and Confidence (2.213.0).** `PUT /api/cell-marks/{source}/{neuron_id}` with `{"mark": "complete"}`,
`{"mark": "incomplete"}`, `{"mark": "not_one_cell"}` (a merge or a fragment: counted as not complete, kept as its
own mark) or `{"mark": null}` (clear) marks a cell for everyone who may read the volume. It answers
`{"source", "volume", "id", "mark": {"mark", "by", "at"} | null, "changed"}`. `GET /api/cell-marks/{source}`
(`?ids=1,2,3`, `?audit=N` for the newest N changes) lists `{"marks": [{"id", "mark", "by", "at"}]}`. Both refuse
anyone who may not read the volume (a webKnossos volume: 404). The marks are kept in
`<SBFSEM_VOLUME_SETTINGS_DIR>/cell-marks/` (`marks.json`, `audit.jsonl`, and `features.json`, the measures last seen
of each marked cell).

Every Volume Query row then carries `Mark`, `MarkedBy`, `MarkedAt`, `Confidence_pct`, `ConfidenceLow_pct`,
`ConfidenceHigh_pct` (a 90 % bootstrap interval) and `CalibratedOn`, and each volume's `about` a `calibration`:
`{"kind", "scope": "volume" | "kind", "on", "calibrated", "n_complete", "n_incomplete", "volumes", "min_per_class",
"method": "logistic" | "isotonic", "brier_cv", "brier_base", "reliability": [{"predicted_pct", "observed_pct",
"n"}], "text", "worth"}` (`sbfsem.analysis.calibration`). Confidence is blank, and `CalibratedOn` reads
*Uncalibrated*, below 10 marks of each class in the volume and in its kind. `POST
/api/volume-query-jobs/{job_id}/rescore` fits a finished search again as the marks stand now, and answers the shown
rows' `["Source", "ID", ...those columns]` and each volume's `calibration`.

The table is kept in `<SBFSEM_CACHE_DIR>/cell-surveys/<dataset>/<mapping>/survey-v<N>.csv.gz` with its
`.json`. Each volume's answer carries it as `segmentation.survey` (null before the first), and a search
never reads the segmentation itself. Like every webKnossos route, the job and its poll answer the
volume's readers only: anyone else gets the 404 of a volume that does not exist. A Viking volume is a
400.

A job: poll `/api/mesh-jobs/{job_id}`; its `result` once done is `{"matched",
"total", "shown", "keys", "rows", "summary", "per_volume", "volumes",
"score_text", "exact_score_text", "measure", "measure_run"}`: the first 5,000 rows found as
arrays in `keys` order, the averages per label, each volume's count, and how each volume's
table was had (`how`: `built`, `updated` or `kept`, when, and in how many seconds).
`measure` is `{"to_measure", "cap", "workers", "measured", "estimate_s"}`: the cells found
not measured yet, the most a run measures, how many at a time, the rows measured, and a run's
low and high seconds. `measure_run`, after `"measure": true`, is `{"asked", "measured",
"failed", "left", "seconds"}`, each failure `{Volume, Source, ID, Why}`. The files, for ten
minutes: `cells.csv` (every row found), `labels.csv` (the averages per label),
`xlsx` (Cells, By label, About), and since 2.190.0 `json` (`{"query", "found", "of",
"volumes", "columns", "cells", "by_label"}`, the cells as records) and `ids.txt` (the IDs found,
one a line, each volume's under a `# <volume>` line). They are named
`advanced-find-<volumes>[-near-c<id>].<ext>` (`volume-query-…` before 2.190.0).

Each volume's table is built from Viking's whole-volume `$apply` groupings
(`ODataClient.survey_*`: per structure, counts by `TypeCode`, the sections, box and
radii, the links, the Terminal and Off Edge marks, who last wrote each annotation, the
somata, the child structures by type, the StructureLinks by both ends; and
StructureFreshnessBatch for the last edits). It is kept while
`ODataClient.survey_fingerprint` (the counts of annotations, LocationLinks and
StructureLinks, and the newest annotation and structure) holds; when it moves, only
the structures whose freshness moved are asked again (at most 2,000; more, and it is
built again whole), and every table is built again after six hours.

## Mosaic

| Method | Path |
|---|---|
| POST | `/api/mosaic-job` |
| GET | `/api/mosaic-files/{job_id}/{name}` |

2.128.0 (the analysis plan's C1): how one type of cell tiles the retina
(`sbfsem.analysis.mosaic`). A job, because the cells of a label search are
loaded for it: the answer is `{"job_id", "status", "kind": "mosaic",
"weight_mb", "cells", "skipped_types"}`; poll `/api/mesh-jobs/{job_id}`, whose
`result` once done is the mosaic, and `DELETE` it to stop.

```json
{"source": "RC1", "label": "GAC Aii", "exact": true, "window": "somata", "samples": 1000, "seed": 0}
```

`cells` (cell IDs, 3 to 500) or `label` (with `exact`), one of them: a label is
searched for as Find does, and only structures of type Cell are kept
(`skipped_types` counts the others). Every cell is drawn as the volume's
defaults draw it, loaded or not; one not loaded is fetched without its synapses
and not added to the table of loaded cells. `axon` maps a cell ID (as a string)
to the Location IDs where its axon starts, left out of its field. `window` is
`somata` (the somata's convex hull grown by √(n / (n − m)), Ripley and Rasson
1977), `fields` (the hull of the fields and somata) or `polygon` with `corners`
(`[[x, y], …]` in µm, 3 to 500). `bin_width_um` (above 0, at most 1000) and
`num_bins` (1 to 200) are the density recovery profile's; left out, a fifth of
the hexagonal spacing at this density, rounded down to 1, 2 or 5 times a power
of ten, and enough bins for 2.5 spacings. `samples` (1 to 10,000) random
patterns, fewer when they would pass 4 million points; `seed` fixes them.

The result holds `summary` (`cells`, `window_area_um2`, `density_per_mm2`,
`nnd_mean_um`, `nnd_sd_um`, `nnd_n`, `near_edge`, `nnri` with
`nnri_random_mean`, `nnri_random_95` and `nnri_p`, the same for the Voronoi
domains as `domain_*` and `vdri*`, `hexagonal_spacing_um`, `drp_bin_um`,
`drp_bins`, `effective_radius_um`, `maximal_radius_um`, `packing_factor`,
`field_*`, `coverage_union`, `coverage_density`, `window_covered`,
`field_to_spacing`, `samples`, `left_out`), `rows` (the summary as the card
shows it), `cells` (`Volume`, `CellID`, `Label`, `SomaX_um`, `SomaY_um`,
`SomaDiameter_um`, `SomaLocationID`, `NearestNeighbor_um`, `NearestCellID`,
`ToEdge_um`, `NearEdge`, `DomainArea_um2` (null where `DomainCut`),
`FieldArea_um2`, `FieldDiameter_um`, `AxonLeftOut`), `left_out` (each with
`Why`), `missing` (cells that could not be read), `profile` (a row per bin:
`From_um`, `To_um`, `Cells`, `AreaInWindow_um2`, `Density_per_mm2`), `window`
(its corners) and `map_png` and `profile_png` (base64).

`GET /api/mosaic-files/{job_id}/{name}` sends `cells.csv`, `profile.csv`, `xlsx`
(Summary, Numbers, Cells, Profile, Random, About with the volume's retina
position), `map.svg` or `profile.svg` of a finished job, for ten minutes; 409
before it is done, 404 after or for another name.

## Completeness, the synapse check, NEURON and the data snapshot

| Method | Path |
|---|---|
| GET | `/api/neurons/{source}/{id}/completeness` |
| GET | `/api/neurons/{source}/{id}/completeness/{name}` — `tips.csv`, `synapses.csv` or `xlsx` |
| GET | `/api/neurons/{source}/{id}/synapse-check?min_sections=2&max_gap_um=1&duplicate_um=0.1` |
| GET | `/api/neurons/{source}/{id}/synapse-check.csv` (the same query) |
| GET | `/api/neurons/{source}/{id}/hoc/{name}?axon=&placement=annotation` — `hoc` or `synapses.csv` |
| POST | `/api/snapshot` |

2.136.0 (the analysis plan's D4, D2, D5 and D6; `sbfsem.analysis.completeness`,
`sbfsem.export.hoc`, `sbfsem.export.snapshot`).

**Completeness** answers `volume`, `cell_id`, `label`, `from_viking`,
`summary` (`tips`, `tips_terminal`, `tips_offedge`, `tips_open` and each
`_pct`, `tagged_not_tips`, `edge` (the line every export carries), `synapses`,
`with_soma_pct`, `without_soma_pct`, `unlinked_pct`, `min_soma_um`), `tips` (a
row per tip: `Volume`, `CellID`, `LocationID`, `Kind`, `Section`, `X_um`,
`Y_um`, `Z_um`), `attachment` (a row per side, `input`, `output`, `other`, `glial` and
`all`: `Synapses`, `WithSoma`, `WithoutSoma`, `Unlinked`, each with `_pct`,
`Partners`, `PartnersWithSoma`) and `attachments` (what each kind means). A tip
is an annotation linked to one other or none, not 5 µm across or more (the
soma); `Terminal` and `OffEdge` are Viking's tags, both read as `OffEdge`. A
partner has its soma in the volume when an annotation of it is at least 5 µm
across, asked of Viking in one query; a synapse with several partners counts
once, as the best attached. A cell not from Viking has `from_viking` false and
no partners. 502 when Viking cannot be asked.

**The synapse check** answers `synapses`, `thresholds`, `counts` and
`flagged` (synapses with any problem), `kinds`, and `rows` (`Volume`, `CellID`,
`Kind` (`one-section`, `far`, `duplicate`, `unlinked`), `Problem` in words,
`SynapseID`, `LocationID` (the annotation to look at), `SynapseType`,
`SynapseName`, `PartnerIDs` (`;`-separated), `Value` (the sections, the gap in
µm, or the other synapse), `Section`, `X_um`, `Y_um`, `Z_um`). A synapse is far
when none of its annotations comes within `max_gap_um` of the edge of one of the
cell's (in the section plane past its radius, with the gap between sections); a
duplicate is another synapse within `duplicate_um` to the same partner, or both
unlinked and of one type, and each of the pair has a row. `min_sections` 1 to
20, `max_gap_um` above 0 to 50, `duplicate_um` above 0 to 5.

**NEURON**: `hoc` is the cell as NEURON's hoc, in plain ASCII: `create soma`,
`dend[n]` and `axon[m]` (past `axon`, the Location IDs where the axon starts, as
`/branches`), each section a `pt3dclear()` and a `pt3dadd(x, y, z, diameter)`
per annotation in µm, then `connect child(0), parent(1)` (or `soma(0.5)`). A
section is a segment between branch points (`/branches`); the soma is a cylinder
along X as long as it is wide. The header names the cell and volume, what was
left out (the fragments the soma's tree never reaches, loops), when it was made
and the setting, its tips and the retina position. `synapses.csv` gives each
synapse's `Section` and `X` (0 to 1 along it, the soma `0.5`) for a point
process: `Volume`, `CellID`, `SynapseID`, `LocationID`, `SynapseType`,
`SynapseName`, `PartnerIDs`, `Section`, `X`, `Region`, `PathDistance_um`,
`NeuronPath_um`, `X_um`, `Y_um`, `Z_um`. `PathDistance_um` runs from the soma's
center annotation through its stack (the Synapse distance card's);
`NeuronPath_um` is NEURON's `distance()` from `soma(0.5)` to `Section(X)`
(2.140.0). A synapse on a piece the soma never reaches has both blank, with no
`Section`. `placement` is the Synapse distance card's:
`annotation` (on the nearest annotation) or `segment` (on the nearest link).

**The data snapshot** takes

```json
{"cells": [{"source": "RC1", "id": 476, "copy": "neighbor.1", "settings": {"render": {}}}], "note": "Figure 3"}
```

(1 to 200 cells; `copy` the copy the page holds, `settings` anything the page
drew it with, kept as it is; at most 2 MB of settings; `note` at most 2000
characters) and answers a zip: per cell `<volume>-c<id>/annotations.csv`,
`annotation_links.csv`, `synapses.csv` and `partners.csv` as Viking has them now
(no account names), with `manifest.json` (`format` `sbfsem-snapshot/1`,
`made_utc`, `build`, `note`, `volumes` with their scale and retina position,
and each cell's `annotations`, `synapses`, `newest_annotation_utc`,
`drawn_with` and `files` with `bytes` and `sha256`), `manifest.csv` and
`README.txt`. The same data at the same minute gives the same bytes. Each cell's
volume is checked first (403); 404 for a cell not loaded.

## Network and export

| Method | Path |
|---|---|
| GET | `/api/network?source=&ids=1,2,3` |
| GET | `/api/network/numbers?source=&ids=1,2,3` |
| GET | `/api/network.{degrees.csv,adjacency.csv,edges.csv,net}?source=&ids=1,2,3` |
| GET | `/api/neurons/{source}/{id}/export/{swc,json,dae,stl,obj,ply,glb}` — the mesh formats (and `mesh.glb`) take the same geometry options as `mesh`, `pixel_size_um` (the closed-curve raster, default 0.05) included since 2026-10-15 `curve_avg_discs`, `curve_avg_paths`, `curve_links_um`, `curve_tie_um`, `curve_bridge_um` and `curve_link_bridge_um` since 2026-10-16, `surface_smooth_um` and `exact_tube_deg` since 2.9.0, `tube_depth_um` since 2.49.0, so a Closed curve or Hybrid cell exports the mesh that is on screen, and `clip_ipl` (with `keep_above` and `ipl_method`) and `clip_z`, which cut the file as the mesh route cuts a render: the viewer sends the clip of a cell clipped on screen (a cut that leaves nothing is the empty-mesh 400); SWC takes `?swc_branch_types=true|false` (default true: branch points 5 and tips 6 as MATLAB wrote them; the app passes false, every neurite node 3). The SWC header lists the type codes present, and since 2026-09-21 `SECTION_THICKNESS_UM`, `ANNOTATION_GRAPH` (annotations, links, connected pieces, loops), `ROOTS`, `DROPPED_LINKS` with one `DROPPED_LINK a b rows n m` per loop (the links in Viking a tree cannot hold: both Location IDs, then their rows in the file) `POSITIONS` (`viking`, or `relaxed f=… bound=…` with `RELAXED_STATS`) and `OPTIONS`; since 2026-09-25 also `ANNOTATIONS_STAMP` (the newest LastModified of the cell's annotations; since 2026-10-16 in UTC whatever zone Viking's OData labeled it with, so one cell's stamp no longer depends on the age of the cache), z written to four decimals (two broke the Temporal volume's 75 nm sections), `SAMPLING` and `R_COLUMN` (what the rows and the radius column are), and `OPTIONS` names every option, defaults included. Since 2026-10-07 `SOMA` gives the soma cutoff (`soma_fraction` of the largest stored radius of the cell's own annotations, not its synapses', and where that radius is), how many rows are typed 1, and that the soma is typed only: no row is moved or dropped for it and every link counts in the file's length (`SOMA none` with `has_soma=false`). `?swc_relax=0…1` writes each node moved toward its neighbors to shorten the path but never outside that fraction of its own annotation (`swc_relax_bound=outline`: its traced outline scaled about its centroid, or its circle; `radius`: a circle of its stored radius — which does not keep a closed curve's node inside its outline); tips fixed, z and R untouched. `?swc_lamellae=true` writes each lamella stack as the chain along it in place of its annotations (header `LAMELLAE`, `LAMELLA_RULE`, one `LAMELLA k locations … sections … rows … cable= joins= joins_inside= internal= leaving= replaced= beyond=` per stack; a chain node's R is half the local width; not with `swc_relax`, 400). `?swc_sampling=sphere` keeps only the rows of Bradley & Withers's minimal sphere network (eq. 1) along each unbranched path, tips, branch points, roots and dropped-link ends always kept (`SAMPLING sphere: N of M rows kept …`). `?swc_radius=modal` writes a closed curve's modal radius in R, a circle's stored radius, and Viking's stored radius of each closed curve as `R_STORED row r`. A build the export cannot run (a Closed curve raster over its voxel limit, an unknown `method`, a render option the service does not have) is a 400 with the reason. The download is named `c{id}-{source}.{fmt}` (`c{id}-{source}-wireframe.{fmt}` for a wireframe): the volume travels with the ID |

`/api/network` returns Cytoscape.js `elements` plus a degree table.
`/api/network/numbers` (2.91.0) returns the same network in numbers: `summary`
(`n_nodes`, `n_edges` (directed pairs of cells), `n_components`,
`largest_component`, `mean_degree`, `max_degree`, `density`) and `degrees` (each
cell's `NeuronID`, `Label`, `Loaded`, `InDegree`, `OutDegree`, `InWeight`,
`OutWeight` (synapses) and `Degree`); a partner that is not loaded counts only
its synapses with the loaded cells. `/api/network.{fmt}` downloads it:
`degrees.csv`, `adjacency.csv` (synapses from the row's cell to the column's,
each row labeled), `edges.csv` (one row per directed pair: the synapses and their
types) or `net` (Pajek, MATLAB's `pajekNET`, each vertex `c<ID> <label>`), named
`{source}-network-{n}-cells-{kind}`. `ids` must be loaded cells (404 otherwise),
one to 500.

## Settings: the debug tools

The app's Settings tab (`static/js/settings.js`). The `admin` routes act on the server
everyone shares, so they need an admin: a name in `SBFSEM_ADMIN_USERS` (built-in or Viking,
any case), a request from the machine itself, or anyone when no sign-in is configured;
anyone else gets 403 naming their account. An action runs only for a body sent as
`application/json` that names it (`{"confirm": "clear"}`), else 400: another site cannot
send that without a preflight, which this app never answers. Each is written to the
journal with who asked (`src/sbfsem_web/api/admin.py`).

| Method | Path | What |
|---|---|---|
| GET | `/api/correction-log?ratio=4` | the Correction log (since 2.22.0; anyone signed in, a Viking user only for the volumes they may open, as `GET /api/neurons`): every loaded copy of a cell under a section correction, by `source`, `neuron_id` and `copy_tag`, with its `mode`, `service_version` and `stos_group`. A copy under the curve fit (`curvefit`, `all`) is `checked`, with `n_annotations`, `n_moved`, `n_next_to_wider` (moved annotations with a linked one at least `ratio` times as wide) and `pulls`: the annotations the correction moved toward their widest linked annotation, at least `ratio` (1 to 50, default 4) times as wide, by a move over `max(2 r, 1 µm)` whose cosine with the line to it is over 0.8 and that does not carry it past it (`frac` at most 1, since 2.22.1). Each pull has `location_id`, `z`, `r_um`, `dx_um`, `dy_um`, `move_um`, `neighbor_id`, `neighbor_r_um`, `ratio` (`null` for a zero-width annotation), `distance_um` (at the registered positions), `frac` (the move's projection on that line over its length: the fit puts a two-link annotation between its neighbors as far as its section is between theirs, so about 0.5 with a section either side, 1/3, 2/3 or 3/4 otherwise) and `cos`, and `moved_with` (chain neighbors that moved the same way by within a quarter of its move). Since 2.36.0 a checked copy also has `n_outlines` (its traced outlines linked to one on another section), `n_outlines_moved` (those the correction moved `outline_rule.min_move_um`, 0.25 µm, or more) and `outline_moves`: the traced outlines the correction moved off the outlines linked to them, longest move first, each with `location_id`, `z`, `r_um`, `dx_um`, `dy_um`, `move_um`, `n_linked`, `overlap_traced` and `overlap_moved` (the shared area over the smaller outline's, summed over the linked outlines, where Viking draws it and with it moved by the correction), `off_share` (the overlap lost over what the same move takes from a circle of its area lying on a copy of itself), `neighbor_id`, `neighbor_z`, `neighbor_r_um`, `cos`, `step_um` (to the linked outline the move points at most, centroid to centroid), `overlap_neighbor` and `overlap_slid` (their overlap as drawn and slid by that step) and `cause` (`shape`: toward that centroid, not past it, and the slide would lower their overlap, so the step is a change of shape; `slide`: it would raise it; `other`: no linked centroid that way and that far). Listed when the move is at least `min_move_um`, `overlap_traced` at least `min_overlap` (0.8) and `off_share` at least `min_off_share` (0.2): `outline_rule`, answered at the top. The ratio does not apply to them. Every copy has `checked_utc` (since 2.86.0: when this server corrected it, `YYYY-MM-DDTHH:MM:SSZ`; `null` for one corrected before). Copies under `off` are not listed; under `neighbor`, or not applied, they are listed unchecked with a `note`: since 2.42.0 every copy loaded is under `neighbor`, whose note says Viking's service no longer runs a curve fit, so only a copy read from a file saved under the fit is checked. `ratio` sets this log only (`ratio_sent_to_viking: false`); `default_ratio`, `min_ratio` and `max_ratio` are answered too. `sbfsem.analysis.correction_checks` |
| POST | `/api/browser/clear-cache` | answers with `Clear-Site-Data: "cache"`: the browser that asked drops what it cached of the site, and keeps its storage and cookies |
| GET | `/api/admin/whoami` | `user`, `admin` (whether this caller may use the routes below), `login`, `admins_named`, `admin_setting`; open to anyone signed in |
| GET | `/api/admin/status` | `version`, `assets`, `instance`, `started_at`, `uptime_s`, `pid`, `supervised` (started by systemd), `service_memory_bytes` (the unit's cgroup, on Linux), `memory` (the service's memory report: cells, copies, annotations, surfaces held), `disk_cache` (`files`, `bytes`, `budget_bytes`), `pool` (`build_processes`, `pool_running`, `pool_recycles`, `recycle_mb`), `builds` (as in `/api/health`, and since 2.86.0 `active`: up to 20 builds running or waiting, oldest first, each `kind`, `label` (cell, volume and technique), `status`, `stage`, `waiting` (`memory` or `machine`, while queued), `seconds`, `weight_mb` and since 2.94.0 `users`, the names that asked for it), `machine` (since 2.86.0: `cpus`, `load` (1, 5 and 15 min, or `null`), `memory_total_mb` and `memory_free_mb` (from `/proc/meminfo`; `null` elsewhere)). The Settings tab asks every 5 s while it is shown |
| GET | `/api/admin/activity` | Since 2.94.0, an admin's (403 for anyone else): who is asking the server what, held in memory since it started. `?polls=true` adds the requests pages repeat on a timer (job polls, the build stamp, the Settings tab's own; hidden by default), `?limit=` the most requests listed (default 300, at most 3,000), `?user=` one person's (a name, or `machine`, `guest`, `open`, or since 2.101.2 the address of a guest's). Answers `now`, `since` (the server's start), `ring_from` (the oldest request kept), `kept` (3,000), `viewer`; `people` (latest seen first: `user`, `origin` (`user`, `machine` for the server's own machine, `guest` for no sign-in where sign-in is on, `open` where it is off), `first_seen`, `last_seen`, `requests` and `polls` since the start, `recent` (requests in the last 5 min), `refused` (4xx), `failed` (5xx), `in_flight`, `last`, `cells` (the latest 12 asked about, latest first)); `in_flight` and `recent` (newest first) requests, each `id`, `at`, `user`, `origin`, `method`, `path`, `query` (decoded; a value whose name says it is a secret is `(hidden)`), `kind` (`page`, `poll`, `api`), `status`, `ms` (to the answer's first line; `null` in flight), and since 2.101.2 for a guest's only `addr` (the address it came from), `agent` (its `User-Agent`, at most 200 characters) and `away` (`true` when the sign-in turned it away: sent to the sign-in page, or 401; such a request never reaches a route and was not listed before); a guest's `query` is kept on every path, not only `/api/`; `visitors` (since 2.101.2: the addresses that asked without signing in, the latest seen first, the last 50 of the 200 kept, each `addr`, `first_seen`, `last_seen`, `requests`, `polls`, `away`, `refused`, `failed`, `agent` (the last sent), `asked` (its last 8 distinct requests, `METHOD path?query`, latest first)) and `visitors_total`; and `builds` (`active`, oldest first, and `ended`, the last 100, newest first, each `id`, `kind`, `label`, `status`, `waiting`, `users`, `waiters`, `created`, `started`, `finished`, `waited_s`, `run_s`, `stage`, `done`, `total`, `weight_mb`, `stop_asked`, `detail`). The Settings tab's Activity asks every 2 s while it is open. Since 2.96.0 it is kept across restarts (`SBFSEM_ACTIVITY_DIR`, `SBFSEM_ACTIVITY_DAYS`): `history` says so (`on`, `keep_days`, `first_day` (the UTC day of the oldest file), `written`, `dropped`), `people` and `recent` are read back at each start, and `builds.ended` is the log's own last 100, from before the restart too |
| GET | `/api/admin/activity/history` | Since 2.96.0, an admin's: a past span from the server's files, `?start=&end=` (seconds since 1970, `end` not included, at most 7 days; 400 otherwise), with `polls`, `user` and `limit` (default 2,000, at most 20,000) as above. Answers the live report's shape: `range`, `people` seen in the span with their counts in it (`first_seen` and `last_seen` within it; `recent` and `in_flight` `null`), `recent` (the span's requests, newest first, at most `limit`), `total` (all that matched), `visitors` and `visitors_total` (since 2.101.2: the span's addresses, at most 200), `in_flight` empty, `builds` (`active` empty, `ended` the builds that ended in the span, newest first, at most 500), `history`, `viewer` |
| GET | `/api/admin/activity/export` | Since 2.96.0, an admin's: the same span, `?start=&end=` (at most 7 days), as a JSON-lines download (`sbfsem-activity-<UTC day>.jsonl`), every request (`{"t": "req", ...}`) and ended build (`{"t": "job", ...}`) in the order written; `polls` (default true) and `user` (a build is kept when the person is among its `users`) filter it. Since 2.97.1 neither route has an admin's own polls (`GET /api/admin/*` on a timer: `status`, `activity`, `whoami`): they are kept in memory for the live report only |
| POST | `/api/admin/clear-renders` | `{"confirm": "clear", "disk": false}`: forget every surface held in memory (with the deviations, error maps and differences measured on them, and the outline replies kept), and with `disk: true` delete the disk cache's files too; answers `memory_meshes`, `disk_files`, `disk_bytes`. Cells stay loaded |
| POST | `/api/admin/recycle-workers` | `{"confirm": "recycle"}`: replace the build processes, as a heavy build does by itself; builds running finish in the old ones. `recycled: false` when builds run in the server process or none has started |
| POST | `/api/admin/restart` | `{"confirm": "restart"}`: 202, then a normal shutdown and exit code 75, which the unit restarts for; a second press while it stops does nothing more. 409 on a server systemd did not start |

## Errors

| Status | Meaning |
|---|---|
| 400 | a valid request the backend cannot satisfy — an unknown export format, an unknown `method`, an empty mesh, a missing boundary cache, `sign: "enclosure"`, `both: true` or a `copy_b` on the blocking `mesh-diff` (all three are a job's: `mesh-diff-job`); a document that JSON cannot hold (a `NaN`) or a saved document that is no longer readable |
| 401 | `{"detail": "Not authenticated"}`: a login is configured and the request has no session (a page request is redirected to `/login` instead). Not asked for `/api/health` and `/api/build`, or of the server's own loopback |
| 404 | unknown volume, or a neuron that is not loaded |
| 422 | malformed parameters or body |
| 403 | the signed-in Viking account has no access to the volume named in the request; or a Settings `admin` route asked by an account that is not an admin |
| 502 | the Viking query failed or timed out |
| 507 | a quota: a saved document over 5 MB (as sent: refused from its declared length, before it is read; and as stored), a full save directory (200 MB), too many folders (100) or documents in a folder (200), or too many attached renders (5,000) |

## Deep links

`GET /open?volume=&cells=&technique=&location=` opens a volume, and optionally
some cells, from a link elsewhere — the Viking Identity site and Viking's context
menus — and with `location` flies the view to that one annotation. `volume` is
the identity server's name for it, and `location` is looked up in that volume. Not an `/api` route: it
serves the app shell with the request stamped in. See
[Viking Identity sign-in](viking-identity.md).

`GET /open-in-viking?volume=&location=` goes the other way: it opens a place in
the Viking desktop client. `volume` is our name or the identity server's;
`location` is a Location ID, or `x,y,z[,downsample]` in Viking's own pixel and
section space (a downsample above `SBFSEM_VIKING_LAUNCH_MAX_DOWNSAMPLE`,
default 32, is capped). The answer is a 302 to
`viking://open?volumeName=&location=`, which the operating system hands to
Viking; with `SBFSEM_VIKING_LAUNCH_MODE=code`, to the identity server's
`VikingLaunch/CreateCode` instead, which redirects there with a one-use code.
With `page=1`, which is what the interface asks for, it answers with a launch
page instead that makes the same hand-off from our origin, refuses off Windows,
and says so when Viking did not open (not installed, or never started on that
computer). `client=test` is the same link for the
unsigned "Viking Test" build, `viking-test://open?volumeName=&location=`, which is
always the direct link, whatever the launch mode: `CreateCode` only redirects to
`viking://`. With `page=1`, `then=viking` or `then=test` names the other client for
the page to offer, on a button, when nothing answers the first (`client` defaults to
`viking`; the bare redirect ignores `then`). Refusals are `text/plain`: 400 for no
volume, a malformed location, or a client that is neither `viking` nor `test` (or a
`then` equal to `client`), 404 for a volume that is not a Viking volume, 403 for one
the signed-in Viking account cannot read. Not an `/api` route, and not in the
OpenAPI schema.

## Volume access

With [Viking Identity sign-in](viking-identity.md) switched on, a request that
names a volume the signed-in account has not been granted is a 403, and
`/api/volumes` and `GET /api/neurons` list only the volumes it has. One
guard on every `/api` route reads the volume from the path (`{source}`), from
every `source=` of the query string and from the `source` of a JSON body (a
body FastAPI reads as JSON: `application/json` in any capitalization, with
parameters or a leading space, or any `+json` type; a body with no
Content-Type at all is read too, because an older FastAPI takes it for JSON),
and refuses the request when any one of them names a volume the account may
not open, so a granted volume in one place cannot stand in for another. Four routes check
themselves as well, on the volume FastAPI parsed, because the guard can only
read what a request says: `POST /api/connectivity/query` and `POST
/api/neurons` (a body without a `source` loads Inferior Monkey, so that is the
volume checked), `POST /api/neurons/freshness` (one volume per cell: a cell of
a volume the account may not open comes back with `freshness: null` and an
`error`, and Viking is not asked about it) and `POST /api/neurons/import` (the
volume is inside the uploaded file). Nothing else is filtered: a job is reached
by its id (`/api/mesh-jobs/{id}`), and the saved workspaces and the shared
libraries belong to no volume. With Viking sign-in off, or under the built-in
login, no route is filtered.

## Options the viewer has no control for

The HTTP API is also the scripting surface, and some of its options have no
control in the viewer (it never sends them, so they keep their defaults there):
the SWC export's `swc_relax`, `swc_relax_bound`, `swc_lamellae`, `swc_sampling`
and `swc_radius`; `soma_fraction` of `morphometrics`; `wireframe_thickness_um` of
a wireframe STL; `ipl_margin` of `stratification`; `include_off_edge` and
`include_terminal` of `open-ended`; `voxel_detail` and `clip_z` of the mesh;
`spline_points` of `closed-curves` and `thickness_um` of `closed-curves/mesh`.
They are tested and meant for scripts; adding a control for one is a product
choice, not a fix.

The bulk SWC archive takes at most 200 structures, and a structure that is not
loaded, or loaded but drawn with other Registration or section-correction
choices than the archive's, and not in the disk cache is a Viking round trip
(the route's own note puts RPC1 c192 at 5 s). The archive stops starting
structures after 240 s (`BULK_EXPORT_BUDGET_S`, under nginx's five minutes) and
is sent with what it built, each structure not reached a manifest row whose
`error` begins `NotAttempted`. That is a 200 and a zip like a whole one, so the
response says it as well: `X-Archive-Asked`, `X-Archive-Written`,
`X-Archive-Failed` and `X-Archive-Not-Attempted` count the structures, and the
viewer reads them (a short archive is saved, and the status line says in red
that it holds only 130 of 150 skeletons and that `manifest.csv` names the rest).
A script that asks for structures it has not loaded should look at
`X-Archive-Not-Attempted` and ask again for those (what was fetched is cached),
or ask for 40 or fewer at a time.

Responses never contain `NaN` or `Infinity`: non-finite floats serialize as
`null`, because `JSON.parse` rejects the alternatives.

Since 2.17.8 a reply with a response model, and a finished job's poll, is
written by pydantic's encoder. A number under 1e-4 whose exponent has one
digit is then spelled another way (`0.00001` where 2.17.7 wrote `1e-05`,
`1e-6` for `1e-06`); any JSON parser reads the same value. Every other byte is
as before.

Since 2.19.7 a finished error map or difference (`mesh-deviation-job`,
`mesh-diff-job`) is held as the JSON text its poll sends, written once from the
measurement's arrays when the job ends, the same bytes as before. On production
the error map of a 3.54 M-vertex surface (Inferior c1178) holds 48 MB of text
in the web process where its lists held 277 MB, and its final poll takes 0.02 s
where it took 0.49 s.
