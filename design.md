# Sticks & Clay design guide

This is the application's UI design reference, based on the existing theme in `src/styles.css` and the running project list and project workspace inspected on 2026-09-29. Project-specific asset design references are separate, versioned documents stored in the database.

## Character

Sticks & Clay feels like a calm creative workshop: warm ivory surfaces, forest-green typography, sage accents, generous space, and restrained outlines. The assets and reference images provide the visual variety. Keep the interface quiet enough to compare 3D models or graphics and read detailed design feedback.

Page copy is plain and task-oriented: headings name the thing on the page (“Projects”, the project name, “Design reference · v3”), and there are no eyebrows, taglines, slogans or arrow glyphs. The brand combines a shaded forest-green stick overlapping a softly rounded terracotta cube with a rounded, solid-green Sticks & Clay wordmark. The transparent header lockup lives at `public/brand/sticks-and-clay-lockup-v2.png`; the standalone emblem and favicon use `sticks-and-clay-mark-v2.png` and `sticks-and-clay-favicon-v2.png`. Render the lockup at 220px wide on desktop and 200px on phones, with descriptive alternative text and an accessible home link. Reserve terracotta for the brand so forest green remains the action color.

## Palette

These colors now back semantic shadcn tokens in `src/styles.css` (`--background`, `--primary`, `--card`, and related roles). Use those tokens through shadcn components and Tailwind utilities; keep this guide synchronized when changing the theme.

| Role | Color | Use |
| --- | --- | --- |
| Canvas | `#f5f5ee` | Page background |
| Main ink | `#273b33` | Body text and headings |
| Header / modal surface | `#fafbf5` | Shared chrome and dialogs |
| Card surface | `#fcfcf8` | Project and model cards |
| Panel surface | `#fbfcf6` | Workspace sections |
| Primary action | `#284e3c` | Main buttons, with `#fbffe9` text |
| Primary hover | `#39634c` | Hovered primary buttons |
| Secondary action | `#fffef7` | Default buttons; hover `#e8ecdf` |
| Supporting text | `#7a8273` | Introductory copy |
| Serif accent | `#76846a` | Emphasized home headline |
| Card border | `#dce1d5` | Fine structural outlines |
| Brand clay | `#bd795c` | Terracotta accent in the brand emblem |
| Progress fill | `#829e5e` | On a `#e4ead9` track |
| Viewer background | `#e9ede8` | Daytime React Three Fiber lightbox stage |

Status badges pair text with color:

| State | Background | Text | Border |
| --- | --- | --- | --- |
| Ready / done / approved | `#e5efcf` | `#466630` | `#d3e0bd` |
| Designing / building / judging / running | `#e8edf8` | `#5b6e98` | `#d8e0f3` |
| Failed | `#f6e5df` | `#9a5142` | `#e9d1c9` |
| Warning / review | `#f8efd6` | `#967126` | `#eadcb9` |

One shared `StatusBadge` (`src/components/status.tsx`) maps every workflow status and verdict to a tone and label: neutral for queued or cancelled, blue with a spinner for anything in progress, green for complete or approved, amber for review or completed with issues, red for failed. The shared `Progress` shows the phase label, a percentage and the bar. There is no separate agent-lifecycle badge.

## Typography and spacing

- The font stack starts with Inter, then system sans-serif fonts; the app does not currently load a bundled Inter font. Base text is 14px. Georgia supplies the italic headline accent; code, transcripts, and the design editor use system monospace.
- Page titles use the shared `.page-header` (clamp 26–38px) with a breadcrumb trail above them. Admin pages keep the larger `.page-heading`. Section headings are 20px; card headings are 17px. Most headings use moderate weights around 530–570.
- Supporting text is generally 12–14px with relaxed line height. Small labels and metadata are 12px minimum (`--text-xs` is 12px); never go below it.
- Main content is centered at a maximum width of 1330px, with desktop padding of 48px 40px 65px. The header is 82px tall on desktop, with its contents aligned to the main content. Grids use 23px gaps; panels use 26px padding.
- Use 7px corners for controls, 10px for panels, 12px for cards, and 16px for dialogs. Separation comes primarily from spacing and 1px borders. Card hover shadows are subtle; dialogs use a stronger shadow.

## Components and layout

Place alert text in the shadcn AlertDescription component so it uses the content column and wraps within the panel on phones. Project-list polling errors clear after a successful refresh; creation-dialog errors remain visible until the next form action.

- **Project list:** “Projects” with a count and a New project button; an empty workspace gets one sentence explaining the flow. Search, active/attention filters, and newest/name sorting sit above the three-column card grid. Setup offers visible 3D assets / Graphics / SVG files radio choices. Cards show their collection type.
- **Project cards:** a 16:9 cover showing the newest completed project photograph (reference image fallback; graphics and references keep their full image with contain sizing and padding). Status sits top-left, the asset type bottom-left and the actions menu top-right, outside the link. The card meta line carries the date and the Generated collection / Reference image label. Status describes queued, active, attention or completed work, separately from design approval; unsent drafts say Draft. Show asset/completion counts, name, two-line description (an italic placeholder when there is no brief), and a rounded estimated cost. The Show filter adds Archived; archived projects are hidden from All and from the count. When no reference exists, use the existing soft sage gradient and thin Layers icon.
- **Project workspace:** breadcrumb, project name, a meta row (attention badge, asset type, and an activity link showing the request count and estimated cost), the primary Add asset action, an actions menu (Archive or Unarchive, and Delete while nothing has been generated) and, before approval, a Review design action. Four tabs sit below: Design (its version, or Needs approval), Assets (asset count and an amber "N to review" hint), Export (done count) and Activity. The tab lives in the URL as `?tab=`. Design holds compact secondary tabs for the Reference document, Mockups and (3D only) Materials, kept in `?view=`, with the project's original brief collapsed above the reference; Mockups needs an approved design and says so otherwise. Assets shows stage chips (Ideas, In progress, Review, Done) with counts and an attention hint, kept in `?stage=`, then the stage's one-line meaning, its search field and its action (Import model on Review for 3D). An approved project opens on Assets at the first stage with work in the order Review, In progress, Ideas, Done; an unapproved one opens on Design. Export lists the zip export and, below it, any collection renders (3D lineup and demo scene, or the 2D sheet). Old tab links (Style, Mockups, Materials, Ideas, Ready, In progress, Review, Done, Board, Models, Collection, History) map onto the new tabs, views and stages. There is no Style tab: the reference images (which mockups can join) are the visual direction. An archived project stays readable behind a notice, with generation, mockups and design updates blocked.
- **Models:** 240px cover images with an opt-in inline 3D quick preview, readable status, asset name, brief, triangle/cost metadata, and separate GLB/source downloads. Only one card preview is active at a time; collection renders sit in a collapsed Collection studio section below model cards when available.
- **Graphics:** preserve the full square, portrait, or landscape image with contain sizing rather than cropping it into the model-card ratio. SVG generation assumes a square vector canvas. Pixel art and graphics offer optional width and height in the Design tab, with per-asset overrides in Generation settings. Pixel-art projects show their images enlarged without smoothing (`image-rendering: pixelated`, via the `pixelated` prop on `AssetImage` and the lightbox) so every cell stays a sharp square; their files are tiny, so they are stored and previewed losslessly. Cards expose the PNG or SVG download, generation status, brief, cost, and a link to activity. Do not show Blender, triangle, judge-round, 3D preview, or collection-scene controls for graphic projects.
- **Design reference:** a studio split like the model page: the Design chat on the left (sticky; stacked below the document on phones) and the document with its reference sidebar on the right. The new project's brief is design v1 verbatim, with no AI processing, so a blank brief starts from the project name. The chat lists every revision as a message with its author, approval state and a Revert to this button (reverting writes a new revision) and a collapsed comparison with the current version. An AI draft waits as the current revision with Accept (approve) and Discard (revert to the previous approved version). The composer offers Change (apply a request), Improve (AI tightens the whole design) and Mockups (jump to the Mockups tab). Provider failures show plain-language text with Try again, Edit prompt and, for usage limits, a link to Settings. History actions wait while there are unsaved edits, a running update or a stale document. The document keeps Edit, Save as draft, Save and approve (or Approve when nothing changed), Discard edits and revision restoration; saved drafts need approval and existing batches retain their snapshots. Readable Markdown with section links; the editable source is monospace and preserves unsaved text while editing or previewing.
- **Activity:** requests grouped by asset with asset, action and outcome filters. Actions use the same readable labels and role icons as the model page (Build, Photography, Judge, Design reference, Collection plan), never raw role ids. Expandable rows prioritize action, timestamp, outcome and estimated cost; technical model/engine details, exact cost, token counts with inline colour swatches, and transcripts live inside. Mobile rows stack without hiding status. Label missing prices as not yet priced, distinct from unfinished jobs.
- **Forms:** shadcn Label, Input, Textarea, and Button with stacked labels, ivory surfaces, generous padding, and dashed upload areas. Use Alert for errors.
- **Dialogs:** shadcn Dialog with focus management and Escape behavior; centered on a translucent green overlay with blur. Every dialog ends in a `DialogFooter` with a Cancel button (DialogClose) and one primary action; forms scroll inside while the footer stays visible. Standard dialogs are 570px wide, constrained by the viewport and a 92vh maximum height. Model inspection uses a dedicated page.
- **3D preview:** neutral lighting and background, orbit/zoom controls, loading/error text, and a short interaction hint. Let the asset's material colors remain the focus.
- **Icons and motion:** use `lucide-react` line icons. Existing hover transitions last 0.15–0.2s; activity spinners rotate over 1.4s. Avoid decorative motion that competes with work in progress.

## Responsive behavior

| Width | Existing behavior |
| --- | --- |
| Above 900px | Three-column cards, four statistics, document plus sidebar, 480px viewer |
| 601–900px | Two-column cards, document sidebar moves below into two columns, 380px viewer |
| 600px and below | One-column cards and collection renders; two-by-two statistics; stacked headings and actions; full-width main actions; two-row header; 19px main side padding; 42px home title and 34px project title; 320px viewer |

At phone sizes, dialogs use 12px outer padding and smaller inner padding. Render grids stack, tabs become more compact, and long text must wrap without widening the page. These breakpoint values come from CSS; model details are checked at desktop and phone widths.

## Interaction and content rules

In the collection, failed processing after model creation appears as a recovery alert below the model grid. Reserve model cards for existing assets and unfilled generation slots. Show collection renders only for batches represented by the current models; keep previous iteration artifacts in storage.

When queued or running work exists but the worker heartbeat is stale, the project list and workspace show one alert explaining that generation is paused, with a link to Diagnostics. Show active design updates in the project status and on their source model, separately from the model's approval. Disable design saves during an update. Preserve unsaved edits when a new revision arrives and offer an explicit discard-and-load action before approval. The queue includes design generation, design updates, and immediate name/brief drafts alongside generation jobs.

Use concise, specific actions such as “New project,” “Generate models,” and “Save and approve.” Keep failure, review, approval, and completion with issues distinguishable. Progress describes workflow milestones, not a time estimate. Label model costs as estimates and retain access to their breakdown.

The shared model viewer is a quiet lightbox, not a separate visual language: softly lit sage daylight, a charcoal-blue night option, and an optional grid. Its floating controls use the app's existing shadcn buttons and translucent ivory surfaces. Offer bounded-zoom orbit, a four-direction split view (front/right/back/left), and a collision-free first-person fly camera. Use the compact Three.js editor-style XYZ axis helper in the top-right; its six axis endpoints snap the camera to orthographic directions. Keep reset in the main toolbar, fullscreen at the bottom-right, and make all UI optional for small previews. The shading menu offers Realistic, Solid, Normals, and Wireframe modes. The camera menu highlights its trigger while open and copies the current scene (all four panes in split mode) as a PNG or downloads it, with visible success/error feedback. Model loading uses the shared viewer skeleton. Keep controls reachable at phone width and provide accessible labels for icon-only actions.

Use semantic links for navigation and buttons for actions, associated form labels, descriptive image alternatives, visible keyboard focus, and text alongside status colors. For new or revised dialogs, verify keyboard operation, focus management, and Escape behavior. Check contrast and touch targets when adding controls; the existing small muted labels are a visual baseline, not an accessibility certification. Respect reduced-motion preferences when extending animation.

## Maintaining the theme

Start with `src/styles.css`, `src/components/ui/`, `src/routes/__root.tsx`, and the relevant route/component. Use the installed shadcn primitive for controls that have one; preserve app-specific layouts and use semantic theme tokens for new colors. Skeletons mirror project cards, workspace statistics, queue entries, agent cards, text, images, and the 3D viewer while loading. Keep loaded content visible during background polling. Validate UI changes in both the project list and a populated workspace, including phone width and loading, empty, review, error, and long-content states relevant to the change. Update this guide when intentional changes alter the shared visual language.

## Administration and texture inspection

Activity (`/activity`, formerly Admin → Queue, which redirects there) opens with estimated cost across all projects (today, last 7 days, all time, request counts, and a per-project table linking to each project's activity) labelled as estimates, then pause and concurrency controls above job operations. When the worker heartbeat is stale the queue status says "Paused: worker not running" in warning tone with a Diagnostics link instead of the accepting state. Job cards name builds by asset type (Pixel art build, Graphic build, SVG build, CAD build, Model build), show the job type only when it differs from the title, and failure cards show the first line of the real error in plain language, link to the exact asset or project, offer Resume whenever the server can resume or retry the job, and keep the raw error under a collapsed Technical details. Settings pages (`/admin`, which redirects to General) share a bordered left sidebar for General, Agents, MCP server and Diagnostics; below 900px it becomes a compact horizontal subnavigation so page content keeps enough width. They use the same `.page-header` heading as the rest of the app. The main navigation is Inbox, Projects, Activity and Settings; at phone widths it becomes a full-width second row of four labelled 48px links. Settings cards use restrained shadows, clear status badges and dense but readable control groups; functional text is at least 12px and muted text uses `--muted-foreground` or darker. Agents groups roles by stage (Drafting, Design, Planning, Build, Review, Photography, Materials) in collapsed sections whose summary line shows the stage's models and effort; each role keeps its model and effort or quality override and save action, with the role id, engine and read-only prompts under Technical details. Diagnostics uses status cards, readable job labels with links to the affected asset or project, and redacted operational details. General settings groups timeouts and generation defaults (review rounds, not judge rounds) with a persistent save action; model pricing stays repository-managed. Model detail pages are a studio split like a chat tool: the conversation column on the left carries the model heading, the build story as messages (user bubbles for the brief and change prompts, agent cards for each recorded step with judge scores and Read review / Inspect links) and a pinned composer; the preview pane on the right fills the rest of the viewport with media tabs, the version picker, Download GLB, Blender source and a More files menu (source bundle, LODs, sprite sheet, only when they exist) in its top bar, then the viewer, a facts strip (triangles, dimensions, stage, version, cost estimate), the pipeline and the tabbed records (Review, Analysis, Tools, Versions, Activity) scrolling inside the pane. The breadcrumb stops at the project because the model heading is the current page; the original brief stays collapsed at the top of the build story. On phones the heading, preview, feed and composer stack. Selected media, section and version persist in the URL. Any image asset (renders, textures, visual target, review thumbnails) opens in a lightbox with arrow-key paging, download and open-original actions. Texture cards open the selected version's image for inspection/download.

## Reference image intake

The project setup dialog uses Uppy’s inline Dashboard for local reference-image selection, drag-and-drop and scoped clipboard paste, with a separate **From URL** disclosure backed by the app’s import endpoint. Show the six-image count, supported formats and 8 MB limit before selection. Selected and saved images share a thumbnail grid with individually labelled remove buttons; use three columns on desktop and two on phones. Keep URL import errors inside the uploader, retain selections after errors, and disable competing intake/submission actions while importing. Do not intercept text paste in form fields. Theme Uppy with the workshop’s semantic colors and use existing shadcn Button, Input, Collapsible and Alert components around it.

The design reference sidebar uses the same uploader during review and editing. Save reference changes with the document through Save as draft or Save and approve. Discard edits restores both text and saved references. Polling and toggling the document preview preserve selections. Adding an image does not automatically rewrite the generated design.

## Design mockups

Mockups is the optional workflow step after Design, usable once the design is approved, laid out like the design studio: a Mockup chat on the left and a gallery of every mockup on the right. Generation uses the configured ChatGPT Image API for 1–4 landscape concept images from the frozen approved design and its references, with an optional description, honest queued/running states, partial results, cancellation and failed-job resume. Each generated image becomes its own saved mockup, so earlier design versions stay in the gallery.

Every mockup can be revised (the chat composer then shows it as the base and the image is sent first), downloaded, deleted behind a confirmation, or marked **Use as reference**. A reference mockup shows a green border and a Reference badge and can be removed from the references again; it then appears among the reference images on the Design tab, where each saved image has an optional context field and an X to remove it. References and their context go to every mockup and batch started afterwards. Users can also upload PNG, JPG or WebP mockups. Open images in the shared lightbox. Keep concept previews separate from final assets and uploaded references, and explain that image requests are paid and recorded in Activity & cost.

## Model and graphic ideas

The collection's Add ideas dialog captures the brief (required), an optional title, requested count, review rounds and sprite or canvas settings. Every idea has a title: the owner's own, or one that a small paid AI request writes from the brief when the field is left empty (recorded in Activity as Idea title draft). A provider failure rejects the save with its message instead of storing an untitled idea; typing a title avoids the request. Edits keep the saved title, and clearing it writes a new one from the current brief. Ideas saved before titles existed show the first line of their brief until they are edited. With an approved design its primary action is Save and start; Save for later keeps the idea without queueing anything. Before approval only Save idea is offered. AI brief drafting remains optional and paid. Saved ideas appear in a compact table in the Ideas stage: one row per idea with its title, the first line of its brief beneath it (omitted when it would repeat the title), count, settings and Start, Edit and Discard actions. Saving or starting opens the Ideas stage. Edit opens the idea dialog with its saved brief and settings; Save changes updates only an unstarted idea and does not queue generation. Starting requires an approved design and snapshots the design and collection guidance at that time. A started idea moves into the asset collection as a queued batch; repeated starts reuse that batch. Discard removes only an unstarted idea.

Every idea and asset has one stage: Ideas, In progress, Review and Done. Ready is an owner's marker inside Ideas and Done is the owner's acceptance, not generation steps. The pressed stage chip lists only that stage, as the ideas table or the card grid with the search field beside the stage meaning. Each empty stage explains what moves an asset there. Mark ready shows a green Ready pill on the idea row; it never starts paid work, and starting stays available. A started idea is replaced by its assets. An asset is In progress until it finishes (failures, cancellations and targets awaiting approval stay there with their own badge and recovery action), then waits in Review until the owner accepts it. Accept moves it to Done without changing the AI verdict; Back to review undoes it. Iterate creates a new attempt in the same collection entry, so the entry returns to In progress and then Review while the accepted attempt stays in history. The newest attempt of each entry decides its stage.

A generated asset can be returned to ideas from its asset card and its asset page header (hidden on archived projects). The dialog creates a new, unstarted idea and offers an unchecked Also delete this model or graphic option. The idea is the one the entry was started from, looked up through the first attempt so iterations share it: same title, brief, settings and Ready marker, with the original idea left as it was. Assets that never came from an idea (direct generation, forks, imports) get one built from the asset: its name as the title, its own prompt as the brief, one deliverable and its batch's settings. No AI request is made. Deleting is one step with creating the idea, so a refused delete (the asset is still generating) leaves no idea behind; the checkbox is disabled until it has finished.

The Inbox (`/inbox`, the home page; `/board` redirects there) lists what needs the owner across projects in three sections: Decide (finished versions and designs awaiting a decision, with Accept and an Accept all action), Fix (failures and stuck batches with Resume and a sequential Resume all) and Running (queued or working jobs). Each row shows a thumbnail, the asset and project, the status, and the decision buttons; it polls every 5 seconds. An empty Inbox says nothing needs you and links to Projects. On phones rows stack and the first decision stays above the fold.

The Export tab lists each collection entry's latest finished attempt with a checkbox, thumbnail and Done or Review badge. Only done items is on by default; an empty list offers to include all finished assets. Export N as zip stores one archive with every saved file of each asset (model, Blender source, scripts, renders, LODs, sprites, images, visual targets) in a folder per asset, plus a manifest, and starts the download.

Put the brief first in the idea dialog, followed by a bordered Generation settings group. Keep count and review rounds or canvas side by side on desktop and stacked on phones. Sprite delivery uses an inline checkbox; show cell size and animation frames only when enabled. Scroll the fields independently and keep the Save idea footer visible.

## Model and graphic pages

The model page puts the viewer first. The left column is the build story: a collapsed original brief, then the recorded steps as readable messages with the step's role icon. Visual target, build, photography and judge steps come from actual model runs; do not invent stages for older or unreviewed builds. Finished steps fold to a one-line summary (icon, label, judge score, state) that expands on demand; the latest or running step stays open. A judge step shows the opening lines of its summary with Read review (and its finding count), which opens the Review tab; the full review appears only there, never a second time on the page. While a version is working, the milestone progress sits under the status in the header; it stays separate from judge approval. A failed version shows one alert with its error and Resume.

There is one asset page: `/projects/:id/assets/:assetId` redirects to the newest version's page, or to Ideas when nothing was generated. The header holds the breadcrumb and an Asset N of M pager, the asset name with Rename, then one control row: a Version N of M switcher (each option shows its status and date), the status and AI verdict badges, and the same decision buttons as the asset card (Accept, Request changes, which focuses the composer, Back to review, Abort or Resume) with Fork, Return to ideas and Delete under More actions, plus Edit asset, which changes the brief and settings for future versions. Active jobs sit below. The asset's history appears in the Activity record tab (graphics: an Asset history panel). The right column holds the media tabs, the build picker and downloads, the viewer with its facts, and the record tabs Review, Analysis, Tools, Builds, Activity and Debug. Use Build for a builder output within a version and Version for the asset's generation attempts; do not say attempt.

The 3D and graphic pages share one change composer (Ctrl or ⌘ + Enter sends). It continues from the selected saved build, takes a change prompt and a fresh review-round limit, offers a New visual target switch (off by default, so the change builds straight from the saved version; on, it drafts a target for the owner's approval first), and accepts up to four images by paste, drop or the attach button; parts selected in the 3D viewer appear as removable chips beside the images. On the 3D page Iterate creates a linked continuation with the same name, while Fork variant asks for a new name. On the graphic page a blank message regenerates from the approved design. Below the composer, Asset references manages the references every later version uses (unlike images attached to one change), and on the 3D page a separate design action uses one selected saved render to draft a new project design revision; the render, and when all six reference slots are used the reference to replace, are chosen from thumbnail image choices. The draft requires review and approval.

The graphic page keeps the conversation on the left and the image, builds, visual target and review on the right, with downloads, Fork variant, Return to ideas and Delete in the page actions. Every image there and in the build trace opens in the lightbox.

## Project overview

The project overview puts the brief and the primary generation action in the page header; approved 3D projects also offer an Import model action there, which opens a dialog for a GLB or Blender file and starts a reviewed model. References live in the Design tab. Iterated collection entries show their lineage (Version N, Fork of X) above the original brief rather than the latest change prompt. Collection filter chips (All, In progress, Needs attention, Completed) carry counts and sit beside the collection search. Queued or planning batches occupy ordinary model cards, one per outstanding model; replace those placeholders as model rows are created. A batch that fails after its models exist (the collection render step) shows its error and a Retry renders action on the affected model's card, never as a detached panel. Placeholder cards show honest queue/planning states and must not link to nonexistent models. The collection grid, reference panel and filters adapt to phone widths.

The project setup brief is optional. Use one Draft brief with AI / Refine brief with AI action below the uploader; it works from any of a name, notes or reference images and explains which inputs it uses. Suggest name likewise works from the brief or the references alone, so neither AI action depends on the other. The setup fields scroll within the dialog while its creation footer stays visible. Blank briefs proceed to design generation from the name and references.

## Review and recovery usability

Model reviews lead with the score, outcome, finding counts by severity (minor neutral, major amber, critical red), a short assessment and actionable findings. Each finding shows thumbnails of the archived renders it cites, linking only to the selected version’s renders, with the judge’s view note as a caption; keep the complete judge assessment in Full review. Start the GLB camera at a front three-quarter angle for the workshop’s +Y-forward Blender export convention. Phone viewers offer 44px controls, a consolidated View menu and pinch-to-zoom guidance; retain the full desktop toolbar. Dialog close buttons have 44px hit areas.

Generation uses the label Review rounds per stage, explaining early passes, geometry approval before materials, and the four-pass unjudged path at zero. Queue failures appear above active/history sections with plain-language guidance, expandable error details and links to the exact model or project recovery flow. Preserve existing resume/retry behavior.

PBR material controls live in a dedicated tab within approved 3D collections, using labelled shadcn fields grouped into Scale, Surface and Weathering fieldsets; each saved material's map files sit behind one Downloads menu. Saved material cards show full review sheets, numeric evidence and downloads. Version tools (render again, sprite export, match collection style, fix selected findings) have their own Tools tab in the model records; the sprite export dialog lives there, with palette/timing controls and errors inside the dialog. Saved export history shows complete sheets without cropping and retains cancel/resume actions.

Selecting a mesh in the 3D view or scene inspector adds a removable object reference above the change composer. Show its name and parent path. Tie it to the displayed saved GLB version and clear it when that version changes. Submitted changes retain a reference link to the exact source version in the build story.

New 3D, CAD, SVG and pixel-art ideas include an Approve a visual target first checkbox, on by default. Raster graphics have no preliminary visual target. By default, the build story shows the current target with Approve & build and a feedback field for Revise visual target. Waiting targets use the amber Awaiting your approval status and appear in the Inbox under Decide. Keep the 3D approval card inside the scrollable conversation. CAD, SVG and pixel-art detail pages use the same approval card above the result and retain the target beside the finished output. Show the complete image without cropping.

## Asset vocabulary and cards

Use Asset for the item throughout Ideas, In progress, Review, and Done.
Use Version for one generation attempt and Review round for an AI repair cycle.
Asset cards, Inbox rows and the asset page share actions
(`src/components/asset-card-actions.tsx`): the owner's decisions stay visible as
buttons directly under the title (Approve & build, Accept and Iterate or Regenerate in Review, Abort or
Resume while in progress or failed, Back to review when Done, and Open), while
downloads (PNG/SVG, GLB, Blender source), Fork, Retry renders, References,
Reopen as new idea and Delete sit in a "More actions" menu whose dialog items
open their confirmations. A finished version reads Needs your review (amber)
until the owner accepts it, then Done; the AI verdict shows separately as AI
passed or AI found issues. The brief sits in a collapsed Brief disclosure, and
the design badge appears only when the asset was made from an outdated design.
Discarding an unstarted idea asks for confirmation.

Asset forms edit one asset, with optional named parts and reference images.
New versions freeze those inputs. Three-dimensional parts share one file;
image parts have separate named files. Returning to Ideas preserves history.
Ready is an owner's marker and starting generation remains a separate paid
action. Done requires the owner's acceptance after reviewing the result.

Pixel projects display wrapping color swatches with hex labels above design reference images and mockups. The palette editor applies colors to the design document; normal draft saving and approval persist them. Label swatches with the current design revision so historic images are not mistaken for examples of its palette. AI design changes propose colors for owner approval.

Every Review asset card offers Regenerate alongside its existing actions, on the project page, the Inbox, and the asset page. It creates another version using the current approved design and saved result, preserving previous versions. Disable it while submitting or while the design needs approval; archived projects keep actions hidden.

Outdated asset cards show Regenerate in place of Iterate, including on the graphic detail page. It opens the new-version dialog with an optional change comment and keeps the design-approval requirement.

Workflow attention hints belong to the stage containing the affected assets. Completed versions with review issues flag Review; failed or waiting generation flags In progress.
