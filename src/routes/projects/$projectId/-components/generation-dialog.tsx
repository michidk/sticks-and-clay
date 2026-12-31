import { hasVisualTarget } from "@/lib/visual-target";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { MarkdownTextarea } from "@/components/markdown-textarea";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronDown, LoaderCircle, Play } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { parseBriefList } from "./asset-brief-list";
import { PictureUploader } from "@/components/picture-uploader";
import { useImageUpload } from "@/hooks/use-image-upload";
import { appendReferenceImages } from "@/lib/image-file";
import { request, json } from "@/lib/client";
import type { AssetDraft } from "./asset-drafts";
import type { RuntimeSettings } from "@/lib/contracts";
import type { AssetType } from "@/lib/asset-types";
import type { StartingPoint } from "@/lib/starting-point";
import { ResolutionFields, resolutionFromForm } from "@/components/resolution-fields";
import { StartingPointField } from "./starting-point-field";
import { assetTemplateHints, assetTemplateLabels, assetTemplates, type AssetTemplate } from "@/lib/asset-templates";

type GenerationDialogProps = {
  assetType?: AssetType;
  idea?: AssetDraft;
  projectId: string;
  designVersion: number;
  ready: boolean;
  isGraphics: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefresh: () => Promise<unknown>;
  onSaved: (started: boolean) => Promise<void>;
};

export function GenerationDialog({
  assetType,
  idea,
  projectId,
  designVersion,
  ready,
  isGraphics,
  open,
  onOpenChange,
  onRefresh,
  onSaved,
}: GenerationDialogProps) {
  const [busy, setBusy] = useState<false | "save" | "start">(false);
  const type = assetType ?? (isGraphics ? "graphic" : "model");
  const [startingPoint, setStartingPoint] = useState(idea?.input.startingPoint);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceRun, setSourceRun] = useState("");
  const [sourceRemoved, setSourceRemoved] = useState(false);
  const [sourceUnits, setSourceUnits] = useState<StartingPoint["units"]>(idea?.input.startingPoint?.units ?? "mm");
  const [sourceVersions, setSourceVersions] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    let active = true;
    void request<{ sources: { id: string; label: string }[] }>(`projects/${projectId}/starting-points`).then((result) => { if (active) setSourceVersions(result.sources); }).catch(() => {});
    return () => { active = false; };
  }, [projectId]);
  const [error, setError] = useState("");
  const [modelBrief, setModelBrief] = useState(idea?.input.prompt || "");
  const [parts, setParts] = useState(idea?.input.parts ?? []);
  const uploader = useImageUpload();
  const [referenceNotes, setReferenceNotes] = useState(idea?.referenceNotes ?? {});
  const [savedAssetId, setSavedAssetId] = useState(idea?.id);
  const [expectedReferences, setExpectedReferences] = useState({ references: idea?.references ?? [], referenceNotes: idea?.referenceNotes ?? {} });
  const [skipVisualTarget, setSkipVisualTarget] = useState(idea?.input.visualTargetMode === "skip");
  const [bulk, setBulk] = useState(false);
  const hasAdvanced = (value?: AssetDraft) => Boolean(value?.input.startingPoint || value?.input.parts?.length || value?.references?.length);
  const [advancedOpen, setAdvancedOpen] = useState(hasAdvanced(idea));
  const [spriteEnabled, setSpriteEnabled] = useState(Boolean(idea?.input.spriteTarget));
  const [judgeIterations, setJudgeIterations] = useState(idea?.input.judgeIterations ?? 2);
  const [template, setTemplate] = useState<AssetTemplate>(idea?.input.template ?? "custom");
  const [transparentBackground, setTransparentBackground] = useState(idea?.input.transparentBackground ?? true);

  const [imageSize, setImageSize] = useState<RuntimeSettings["generationDefaults"]["imageSize"]>(idea?.input.imageSize ?? "1024x1024");
  const [briefing, setBriefing] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const assetPlural = "asset";
  useEffect(() => {
    setModelBrief(idea?.input.prompt || "");
    setStartingPoint(idea?.input.startingPoint); setSourceFile(null); setSourceRun(""); setSourceRemoved(false);
    setSourceUnits(idea?.input.startingPoint?.units ?? "mm");
    setSpriteEnabled(Boolean(idea?.input.spriteTarget));
    setSkipVisualTarget(idea?.input.visualTargetMode === "skip");
    setBulk(false);
    setAdvancedOpen(hasAdvanced(idea));
    setParts(idea?.input.parts ?? []);
    setTemplate(idea?.input.template ?? "custom");
    setTransparentBackground(idea?.input.transparentBackground ?? true);
    uploader.reset(idea?.references ?? []);
    setReferenceNotes(idea?.referenceNotes ?? {});
    setSavedAssetId(idea?.id);
    setExpectedReferences({ references: idea?.references ?? [], referenceNotes: idea?.referenceNotes ?? {} });
  }, [projectId, idea]);
  useEffect(() => {
    if (idea) return;
    let active = true;
    void request<{ settings: RuntimeSettings }>("settings")
      .then(({ settings }) => {
        if (!active) return;
        setJudgeIterations(settings.generationDefaults.judgeIterations);
        setImageSize(settings.generationDefaults.imageSize);

      })
      .catch((error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [idea]);
  async function generateBrief() {
    setBriefing(true);
    setError("");
    try {
      const result = await request<{ brief: string }>(
        `projects/${projectId}/model-brief`,
        json({ count: 1, hint: modelBrief }),
      );
      setModelBrief(result.brief);
      await onRefresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBriefing(false);
    }
  }
  async function saveOne(f: FormData, title: FormDataEntryValue | null, prompt: FormDataEntryValue | null, existingId: string | undefined, expected: typeof expectedReferences, start: boolean, onCreated?: () => void) {
    const saved = await request<{ id?: string }>(
      `projects/${projectId}/assets${existingId ? `/${existingId}` : ""}`,
      json({
        prompt,
        startingPoint,
        title,
        visualTargetMode: skipVisualTarget ? "skip" : "review",
        spriteTarget:
          f.get("spriteTarget") === "on"
            ? {
                ...idea?.input.spriteTarget,
                size: Number(f.get("spriteSize")),
                directions: idea?.input.spriteTarget?.directions ?? 8,
                frameCount: Number(f.get("spriteFrames")),
                pixel: idea?.input.spriteTarget?.pixel ?? true,
                loop: idea?.input.spriteTarget?.loop ?? true,
              }
            : undefined,
        count: 1,
        parts: parts.length ? parts : undefined,
        judgeIterations: Number(f.get("iterations")),
        imageSize: type === "graphic" ? imageSize : "1024x1024",
        template,
        transparentBackground: type === "graphic" ? transparentBackground : undefined,
        resolution: type === "pixel" || type === "graphic" ? resolutionFromForm(f) : undefined,
      }, existingId ? "PUT" : "POST"),
    );
    const assetId = saved.id ?? existingId;
    if (!assetId) throw new Error("Asset save returned no identifier");
    onCreated?.();
    const references = new FormData();
    appendReferenceImages(references, uploader.images);
    references.set("referenceNotes", JSON.stringify(referenceNotes));
    references.set("expected", JSON.stringify(expected));
    const updatedReferences = await request<{ references: string[]; referenceNotes: Record<string, string> }>(`projects/${projectId}/assets/${assetId}/references`, { method: "POST", body: references });
    let updatedSource: StartingPoint | null | undefined;
    if (sourceFile || sourceRun || sourceRemoved) {
      const source = new FormData(); source.set("expected", startingPoint?.sha256 ?? ""); source.set("units", sourceUnits);
      if (sourceFile) source.set("file", sourceFile);
      if (sourceRun) source.set("sourceRunId", sourceRun);
      updatedSource = (await request<{ startingPoint: StartingPoint | null }>(`projects/${projectId}/assets/${assetId}/starting-point`, { method: "POST", body: source })).startingPoint;
    }
    if (start) await request(`projects/${projectId}/assets/${assetId}/generate`, json({}));
    return { assetId, updatedReferences, updatedSource };
  }
  async function saveIdea(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const start =
      !idea &&
      ready &&
      (e.nativeEvent as SubmitEvent).submitter?.getAttribute("name") === "start";
    setBusy(start ? "start" : "save");
    setError("");
    const f = new FormData(e.currentTarget);
    if (bulk && !idea) {
      // Each line is saved on its own; saved lines leave the textarea so a retry never duplicates them.
      const items = parseBriefList(modelBrief);
      let remaining = items.map((item) => item.line);
      try {
        if (!items.length) throw new Error("Write at least one brief, one per line.");
        for (const [index, item] of items.entries()) {
          let created = false;
          try {
            await saveOne(f, item.title, item.prompt, undefined, { references: [], referenceNotes: {} }, start, () => {
              created = true;
              remaining = remaining.slice(1);
              setModelBrief(remaining.join("\n"));
            });
          } catch (e) {
            const what = created ? "was saved in Ideas, but a later step failed" : "failed and is still in the list";
            throw new Error(`Saved ${index + Number(created)} of ${items.length}. "${item.line.slice(0, 60)}" ${what}: ${(e as Error).message}`);
          }
        }
        setModelBrief("");
        onOpenChange(false);
        await onSaved(start);
      } catch (e) {
        setError((e as Error).message);
        await onRefresh().catch(() => {});
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      const { assetId, updatedReferences, updatedSource } = await saveOne(f, f.get("title"), f.get("prompt"), savedAssetId, expectedReferences, false);
      setSavedAssetId(assetId);
      setExpectedReferences(updatedReferences);
      uploader.reset(updatedReferences.references);
      setReferenceNotes(updatedReferences.referenceNotes);
      if (updatedSource !== undefined) { setStartingPoint(updatedSource ?? undefined); setSourceFile(null); setSourceRun(""); setSourceRemoved(false); }
      if (start) await request(`projects/${projectId}/assets/${assetId}/generate`, json({}));
      setModelBrief("");
      onOpenChange(false);
      await onSaved(start);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const locked = Boolean(busy) || briefing || uploader.isBusy;
  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        if (!open && !locked) onOpenChange(false);
      }}
    >
      <DialogContent
        className="setup-dialog idea-dialog"
        showCloseButton={!locked}
        onOpenAutoFocus={(event) => {
          opener.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
          event.preventDefault();
          document.getElementById("model-brief")?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) {
            event.preventDefault();
            opener.current.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{idea ? "Edit asset" : "Add asset"}</DialogTitle>
          <DialogDescription>
            {idea
              ? "Changes apply to future versions of this asset."
              : ready
                ? `Start generation now, or save the asset in Ideas and start it later. Generation uses design v${designVersion}.`
                : "Assets wait in Ideas until the design is approved."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={saveIdea} className="setup-form">
          <div className="setup-fields">
            <div className="brief-field">
              <div className="field-heading flex-wrap">
                <Label htmlFor="model-brief">{bulk ? "Briefs, one asset per line" : "Brief (optional)"}</Label>
                <div className="flex flex-wrap gap-2">
                {!idea && <Button variant="ghost" size="sm" type="button" disabled={locked} aria-pressed={bulk} onClick={() => setBulk(!bulk)}>
                  {bulk ? "Add one" : "Add several"}
                </Button>}
                {!bulk && <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  disabled={
                    locked ||
                    !ready
                  }
                  onClick={() => generateBrief()}
                >
                  {briefing && <LoaderCircle className="spin" size={16} />}
                  {briefing ? "Writing brief…" : "Draft brief with AI"}
                </Button>}
                </div>
              </div>
              <MarkdownTextarea
                id="model-brief"
                name="prompt"
                value={modelBrief}
                onChange={(e) => setModelBrief(e.target.value)}
                disabled={locked}
                maxLength={12000}
                rows={bulk ? 8 : 5}
                placeholder={bulk ? "Snow boulder: a 1 m rounded rolling prop, matte off-white snow\nWooden crate: a 60 cm slatted crate, worn pine, iron corners" : `Describe the ${assetPlural} you want.`}
              />
              <p
                className="m-0 text-[12px] text-muted-foreground"
                role={briefing ? "status" : undefined}
              >
                {briefing
                  ? "Writing a brief from the approved design…"
                  : bulk
                  ? `Each non-empty line becomes one asset with the settings below (${parseBriefList(modelBrief).length} so far). Start a line with "Title: " to name it; otherwise AI writes the title, a small paid request per asset.`
                  : "Describe one deliverable: its purpose, silhouette, key features, scale, materials, interfaces, variation and exclusions. Leave empty to let AI propose it from the approved design. Drafting with AI is a paid request recorded in Activity."}
              </p>
            </div>
            {!bulk && <div className="space-y-2">
              <Label htmlFor="idea-title">Title</Label>
              <Input
                id="idea-title"
                name="title"
                maxLength={100}
                defaultValue={idea?.title ?? ""}
                disabled={locked}
                placeholder="AI writes it from the brief"
              />
              <p className="m-0 text-[12px] text-muted-foreground">
                Leave empty and AI writes a short title from the brief, a small paid request recorded in Activity. Without a brief or title, the planner names the asset.
              </p>
            </div>}
            <fieldset disabled={locked} className="idea-settings">
              <legend>Generation settings</legend>
              <div className="idea-settings-grid">
                <div className="space-y-2">
                  {(type === "graphic" || type === "svg") && <>
                    <Label htmlFor="idea-template">Output template</Label>
                    <Select value={template} onValueChange={(value) => setTemplate(value as AssetTemplate)}>
                      <SelectTrigger id="idea-template"><SelectValue /></SelectTrigger>
                      <SelectContent>{assetTemplates.map((value) => <SelectItem key={value} value={value}>{assetTemplateLabels[value]}</SelectItem>)}</SelectContent>
                    </Select>
                    <p className="muted">{assetTemplateHints[template]}</p>
                  </>}
                  {isGraphics && type !== "cad" ? (
                    <>
                      {type === "svg" ? <p className="muted">Square vector canvas (1:1).</p> : <ResolutionFields key={idea?.id ?? "new"} type={type} value={idea?.input.resolution} inherited />}
                    </>
                  ) : (
                    <>
                      <Label htmlFor="idea-rounds">{type === "cad" ? "Review rounds" : "Review rounds per stage"}</Label>
                      <Input
                        id="idea-rounds"
                        name="iterations"
                        type="number"
                        min={0}
                        max={5}
                        value={judgeIterations}
                        onChange={(event) =>
                          setJudgeIterations(event.target.valueAsNumber)
                        }
                        required
                      />
                    </>
                  )}
                </div>
              </div>
              {type === "graphic" && <div className="flex items-center gap-2">
                <Checkbox id="idea-transparent" checked={transparentBackground} onCheckedChange={(value) => setTransparentBackground(value === true)} />
                <Label htmlFor="idea-transparent">Transparent background</Label>
              </div>}
              {isGraphics && type !== "cad" && (
                <div className="space-y-2">
                  <Label htmlFor="idea-rounds">Review rounds</Label>
                  <Input
                    id="idea-rounds"
                    name="iterations"
                    type="number"
                    min={0}
                    max={5}
                    value={judgeIterations}
                    onChange={(event) => setJudgeIterations(event.target.valueAsNumber)}
                    required
                  />
                </div>
              )}
              <p className="idea-settings-note">
                {type === "cad"
                  ? judgeIterations === 0 ? "Build and measure the CAD model once, with no visual review."
                    : `Review seven rendered views and measured requirements for up to ${judgeIterations} rounds; a pass ends review early.`
                  : isGraphics
                  ? judgeIterations === 0
                    ? "Each graphic is generated once, with no review."
                    : `A reviewer inspects each rendered graphic and requests fixes, for up to ${judgeIterations} round${judgeIterations === 1 ? "" : "s"}; a pass ends review early. More rounds add time and cost.`
                  : judgeIterations === 0
                    ? "Four modeling passes with photographs, no judge review or score."
                    : `Up to ${judgeIterations} review round${judgeIterations === 1 ? "" : "s"} each for geometry and materials. Geometry must pass first; a pass ends review early. More rounds add time and cost.`}
              </p>
              {hasVisualTarget(type) && <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Checkbox id="approve-visual-target" checked={!skipVisualTarget} onCheckedChange={(value) => setSkipVisualTarget(value !== true)} />
                  <Label htmlFor="approve-visual-target">Approve a visual target first</Label>
                </div>
                <p className="muted">{skipVisualTarget ? "Off: build directly from the approved design and brief, without a visual target." : "Generate a visual target image and wait for your approval before the build starts."}</p>
              </div>}
              {!isGraphics && (
                <div className="idea-sprite">
                  <div className="idea-sprite-toggle">
                    <Checkbox
                      id="idea-sprite"
                      name="spriteTarget"
                      checked={spriteEnabled}
                      onCheckedChange={(value) => setSpriteEnabled(value === true)}
                    />
                    <Label htmlFor="idea-sprite">Build for sprite delivery</Label>
                  </div>
                  {spriteEnabled && (
                    <div className="idea-settings-grid mt-4">
                      <div className="space-y-2">
                        <Label htmlFor="idea-sprite-size">Sprite cell size</Label>
                        <Select name="spriteSize" defaultValue={String(idea?.input.spriteTarget?.size ?? 64)}>
                          <SelectTrigger id="idea-sprite-size" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {[32, 64, 128, 256].map((n) => (
                              <SelectItem key={n} value={String(n)}>
                                {n}px
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="idea-sprite-frames">
                          Animation frames
                        </Label>
                        <Input
                          id="idea-sprite-frames"
                          type="number"
                          name="spriteFrames"
                          min={1}
                          max={16}
                          defaultValue={idea?.input.spriteTarget?.frameCount ?? 1}
                          required
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </fieldset>
            <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen} className="space-y-4">
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" className="w-full justify-between">
                  <span>Advanced: starting point, parts, references</span>
                  <ChevronDown size={16} className={advancedOpen ? "rotate-180" : undefined} aria-hidden />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-4">
            <StartingPointField type={type} source={startingPoint} file={sourceFile} run={sourceRun} removed={sourceRemoved} units={sourceUnits} disabled={locked} versions={sourceVersions}
              onFile={(file) => { setSourceFile(file); setSourceRun(""); setSourceRemoved(false); }} onRun={(run) => { setSourceRun(run); setSourceFile(null); setSourceRemoved(false); }}
              onUnits={setSourceUnits} onRemove={() => { setSourceRemoved(true); setSourceFile(null); setSourceRun(""); }} />
            <fieldset disabled={locked} className="space-y-3">
              <legend>Parts (optional)</legend>
              <p className="muted">Named parts are generated together as one asset version.</p>
              {parts.map((part, index) => <div key={index} className="space-y-2 rounded border p-3">
                <Label htmlFor={`part-name-${index}`}>Part name</Label>
                <Input id={`part-name-${index}`} value={part.name} maxLength={80} required onChange={(event) => setParts(parts.map((value, position) => position === index ? { ...value, name: event.target.value } : value))} />
                <Label htmlFor={`part-brief-${index}`}>Part brief</Label>
                <Input id={`part-brief-${index}`} value={part.brief} maxLength={2000} required onChange={(event) => setParts(parts.map((value, position) => position === index ? { ...value, brief: event.target.value } : value))} />
                <Button type="button" variant="ghost" onClick={() => setParts(parts.filter((_, position) => position !== index))}>Remove part</Button>
              </div>)}
              <Button type="button" variant="outline" disabled={parts.length >= 8} onClick={() => setParts([...parts, { name: "", brief: "" }])}>Add part</Button>
            </fieldset>
            <PictureUploader title="Asset references" images={uploader.images} onFilesAdded={uploader.addFiles}
              onImportFromUrl={uploader.importFromUrl} onRemove={uploader.remove} disabled={locked} isBusy={uploader.isBusy}
              notes={referenceNotes} onNoteChange={(key, note) => setReferenceNotes((current) => ({ ...current, [key]: note }))} />
            <p className="muted">New versions freeze the project and asset references with their notes.</p>
              </CollapsibleContent>
            </Collapsible>
            {!ready && (
              <p className="note">
                The design must be approved before drafting with AI or starting
                generation.
              </p>
            )}
          </div>
          {error && (
            <Alert variant="destructive" className="error mb-3">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter className="setup-footer">
            <DialogClose asChild>
              <Button variant="outline" type="button" disabled={locked}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant={!idea && ready ? "outline" : "default"}
              name="save"
              disabled={locked}
            >
              {busy === "save" && <LoaderCircle size={17} className="spin" />}
              {busy === "save" ? "Saving…" : idea ? "Save asset" : ready ? "Save for later" : bulk ? "Save assets" : "Save asset"}
            </Button>
            {!idea && ready && (
              <Button name="start" disabled={locked}>
                {busy === "start" ? <LoaderCircle size={17} className="spin" /> : <Play size={16} />}
                {busy === "start" ? "Starting…" : bulk ? "Save all and start" : "Save and start"}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
