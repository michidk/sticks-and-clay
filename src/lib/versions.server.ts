import { committedDirectory } from "../modules/asset-builds/publication.server";
import {
  copyFile,
  cp,
  link,
  mkdir,
  readFile,
  rename,
  rm,
  readdir,
  writeFile,
} from "node:fs/promises";
import { resolve } from "node:path";
import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { runs } from "../db/schema";
import { cleanupGlb } from "../modules/glb/cleanup";
import { handoverGlb } from "../modules/glb/handover";
import { DATA, publishFiles } from "./storage.server";
import { getStorage, localStorage } from "./storage/index.server";
import { writeSourceZip, bundleFiles } from "./source-bundle.server";
import { measureStyle } from "./asset-style";
import {
  archivedModelSchema,
  archivedPhotographySchema,
} from "./model-artifacts";


export async function archiveVersion(
  runId: string,
  directory: string,
  includeRenders = true,
) {
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run) throw new Error("Builder run not found");
  const result = run.result as Record<string, unknown>;
  if (result?.artifacts) return archivedModelSchema.parse(result.artifacts);
  const inputDirectory = await committedDirectory(resolve(DATA, directory));
  // A committed generation is never rewritten, so its files can be hard-linked; a legacy workspace root can change.
  const linkOrCopy = inputDirectory === resolve(DATA, directory)
    ? copyFile
    : (from: string, to: string) => link(from, to).catch(() => copyFile(from, to));
  const destination = `versions/${runId}`;
  const temporary = resolve(DATA, `versions/.${runId}-${crypto.randomUUID()}`);
  await mkdir(temporary, { recursive: true });
  const textures: { key: string; name: string; kind: string }[] = [];
  try {
    // asset.glb and metrics.json are rewritten below, so they must be real copies.
    for (const file of ["asset.glb", "metrics.json"])
      await copyFile(resolve(inputDirectory, file), resolve(temporary, file));
    for (const file of [
      "source.blend",
      ...(includeRenders ? ["front.png", "rear.png", "detail.png"] : []),
    ])
      await linkOrCopy(resolve(inputDirectory, file), resolve(temporary, file));
    const sourceFiles: string[] = [];
    const lods = await readFile(resolve(inputDirectory, "lods.json"), "utf8")
      .then(JSON.parse)
      .catch((error) => {
        if (error.code !== "ENOENT") throw error;
        return [];
      });
    for (const lod of lods) {
      if (!/^asset-lod-[1-3]\.glb$/.test(lod.file))
        throw new Error("Invalid LOD output");
      await linkOrCopy(
        resolve(inputDirectory, lod.file),
        resolve(temporary, lod.file),
      );
    }
    if (lods.length)
      await writeFile(resolve(temporary, "lods.json"), JSON.stringify(lods));
    for (const name of [
      "asset.py",
      "helpers.py",
      "rebuild.py",
      "render.py",
      "build_runtime.py",
      "build_artifacts.py",
      "params.json",
      "build-config.json",
      "build-request.json",
      "sprites.png",
      "sprites.json",
      "sprite-checks.json",
      "sprites.unity.json",
      "sprites.godot.json",
    ]) {
      await copyFile(resolve(inputDirectory, name), resolve(temporary, name))
        .then(() => sourceFiles.push(name))
        .catch((error) => {
          if (error.code !== "ENOENT") throw error;
        });
    }
    for (const name of ["assetkit", "inputs", "script-revisions"])
      await cp(resolve(inputDirectory, name), resolve(temporary, name), {
        recursive: true,
        filter: (path) => !path.includes("__pycache__"),
      }).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    for (const name of await readdir(inputDirectory)) {
      if (
        /^(frame-[0-9]+-[0-9]+|review-[a-z]+-f[0-9]+-d[0-9]+)\.png$/.test(name)
      ) {
        await linkOrCopy(resolve(inputDirectory, name), resolve(temporary, name));
        sourceFiles.push(name);
      }
    }
    // Agent -> platform handover: pure local processing before immutable publication.
    const original = await readFile(resolve(temporary, "asset.glb"));
    if (sourceFiles.includes("asset.py"))
      await linkOrCopy(
        resolve(inputDirectory, "asset.glb"),
        resolve(temporary, "source.glb"),
      );
    // Preserve existing structural validation before best-effort cleanup.
    const originalReceipt = handoverGlb(original).receipt;
    const cleaned = await cleanupGlb(original);
    const processed = handoverGlb(Buffer.from(cleaned.bytes));
    const receipt = {
      ...processed.receipt,
      cleanup: cleaned.cleanup,
      inputSha256: originalReceipt.inputSha256,
      inputBytes: original.length,
    };
    await writeFile(resolve(temporary, "asset.glb"), processed.bytes);
    await writeFile(
      resolve(temporary, "handover.json"),
      JSON.stringify(receipt),
    );
    const metrics = JSON.parse(
      await readFile(resolve(temporary, "metrics.json"), "utf8"),
    );
    await writeFile(
      resolve(temporary, "metrics.json"),
      JSON.stringify({
        ...metrics,
        triangles:
          "triangles" in cleaned.cleanup
            ? cleaned.cleanup.triangles.after
            : metrics.triangles,
        bytes: processed.bytes.length,
        style: measureStyle(
          JSON.parse(
            processed.bytes.toString(
              "utf8",
              20,
              20 + processed.bytes.readUInt32LE(12),
            ),
          ),
        ),
      }),
    );
    await mkdir(resolve(temporary, "textures"), { recursive: true });
    // Keep generated source images plus the exact embedded textures used in the GLB.
    const sourceTextures = resolve(inputDirectory, "textures");
    for (const file of await readdir(sourceTextures).catch((error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    })) {
      if (
        sourceFiles.includes("asset.py") &&
        /^[a-zA-Z0-9_.-]+\.png\.json$/.test(file)
      )
        await copyFile(
          resolve(sourceTextures, file),
          resolve(temporary, "textures", file),
        );
      if (!/^[a-zA-Z0-9_.-]+\.(png|jpg|webp)$/.test(file)) continue;
      await linkOrCopy(
        resolve(sourceTextures, file),
        resolve(temporary, "textures", "source-" + file),
      );
      if (sourceFiles.includes("asset.py"))
        await linkOrCopy(
          resolve(sourceTextures, file),
          resolve(temporary, "textures", file),
        );
      textures.push({
        key: `${destination}/textures/source-${file}`,
        name: file,
        kind: "Source / generated",
      });
    }
    const glb = await readFile(resolve(temporary, "asset.glb"));
    const jsonLength = glb.readUInt32LE(12);
    const manifest = JSON.parse(glb.toString("utf8", 20, 20 + jsonLength));
    const binStart = 20 + jsonLength + 8;
    for (const [index, image] of (manifest.images || []).entries()) {
      const buffer = manifest.bufferViews?.[image.bufferView];
      if (
        !buffer ||
        !["image/png", "image/jpeg", "image/webp"].includes(image.mimeType)
      )
        continue;
      const extension =
        image.mimeType === "image/jpeg"
          ? "jpg"
          : image.mimeType === "image/webp"
            ? "webp"
            : "png";
      const file = `embedded-${index}.${extension}`;
      const start = binStart + (buffer.byteOffset || 0);
      await writeFile(
        resolve(temporary, "textures", file),
        glb.subarray(start, start + buffer.byteLength),
      );
      textures.push({
        key: `${destination}/textures/${file}`,
        name: image.name || `Texture ${index + 1}`,
        kind: "Used in GLB",
      });
    }
    await writeFile(
      resolve(temporary, "textures.json"),
      JSON.stringify(textures),
    );
    if (sourceFiles.includes("asset.py")) {
      const files = await bundleFiles(temporary);
      const manifest = {
        version: 1,
        runId,
        toolchain: {
          blender: metrics.blenderVersion || null,
          helper: metrics.helperVersion || null,
        },
        designInput: run.input,
        instructions: run.systemPrompt,
        files: files.map((f) => ({
          path: f.name,
          sha256: f.sha256,
          bytes: f.size,
        })),
        sourceGlb: "source.glb",
        deliveryGlb: "asset.glb",
        rebuild: sourceFiles.includes("render.py")
          ? "python render.py --mode final"
          : "blender -b --python rebuild.py",
        legacyRebuild: "blender -b --python rebuild.py",
      };
      const bytes = Buffer.from(JSON.stringify(manifest, null, 2));
      await writeFile(resolve(temporary, "build-manifest.json"), bytes);
      // Local storage rebuilds the bundle on request (readStoredFile); remote storage needs the file to upload.
      if (getStorage() !== localStorage)
        await writeSourceZip(resolve(temporary, "source-bundle.zip"), [
          ...files,
          { name: "build-manifest.json", bytes },
        ]);
    }
    await rename(temporary, resolve(DATA, destination)).catch(async (error) => {
      if (!["EEXIST", "ENOTEMPTY"].includes(error.code)) throw error;
    });
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  // Pre-upgrade archives remain immutable if a previously completed step replays.
  const handover = await readFile(
    resolve(DATA, destination, "handover.json"),
    "utf8",
  )
    .then((text) => JSON.parse(text))
    .catch((error) => {
      if (error.code === "ENOENT") return undefined;
      throw error;
    });
  const artifacts = {
    lods: await readFile(resolve(DATA, destination, "lods.json"), "utf8")
      .then((text) =>
        JSON.parse(text).map(
          (lod: { file: string; [key: string]: unknown }) => ({
            ...lod,
            key: `${destination}/${lod.file}`,
          }),
        ),
      )
      .catch((error) => {
        if (error.code !== "ENOENT") throw error;
        return [];
      }),
    ...(await readFile(resolve(DATA, destination, "build-manifest.json"))
      .then(() => ({
        script: `${destination}/asset.py`,
        buildManifest: `${destination}/build-manifest.json`,
        sourceBundle: `${destination}/source-bundle.zip`,
      }))
      .catch((error) => {
        if (error.code !== "ENOENT") throw error;
        return {};
      })),
    ...(await readFile(resolve(DATA, destination, "sprites.json"))
      .then(() => ({
        sprites: {
          image: `${destination}/sprites.png`,
          layout: `${destination}/sprites.json`,
        },
      }))
      .catch((error) => {
        if (error.code !== "ENOENT") throw error;
        return {};
      })),
    ...(handover
      ? { handover: { ...handover, manifest: `${destination}/handover.json` } }
      : {}),
    textures: JSON.parse(
      await readFile(resolve(DATA, destination, "textures.json"), "utf8").catch(
        () => "[]",
      ),
    ),
    glb: `${destination}/asset.glb`,
    blend: `${destination}/source.blend`,
    renders: includeRenders
      ? ["front", "rear", "detail"].map((v) => `${destination}/${v}.png`)
      : [],
    metrics: JSON.parse(
      await readFile(resolve(DATA, destination, "metrics.json"), "utf8"),
    ),
  };
  await publishFiles([
    ...(await readdir(resolve(DATA, destination)))
      .filter(
        (name) =>
          /^(frame-[0-9]+-[0-9]+|review-[a-z]+-f[0-9]+-d[0-9]+)\.png$/.test(
            name,
          ) || ["sprite-checks.json", "sprites.unity.json", "sprites.godot.json"].includes(name),
      )
      .map((name) => `${destination}/${name}`),
    ...artifacts.lods.map((lod: { key: string }) => lod.key),
    ...(artifacts.sourceBundle
      ? [artifacts.sourceBundle, artifacts.script!, artifacts.buildManifest!]
      : []),
    ...(artifacts.sprites
      ? [artifacts.sprites.image, artifacts.sprites.layout]
      : []),
    ...(handover ? [`${destination}/handover.json`] : []),
    artifacts.glb,
    artifacts.blend,
    ...artifacts.renders,
    `${destination}/metrics.json`,
    `${destination}/textures.json`,
    ...artifacts.textures.map((texture: { key: string }) => texture.key),
  ]);
  await db
    .update(runs)
    .set({ result: { ...result, artifacts } })
    .where(eq(runs.id, runId));
  return archivedModelSchema.parse(artifacts);
}

/** Publish immutable photographs and attach them to the exact builder version. */
export async function archivePhotography(
  runId: string,
  builderRunId: string,
  directory: string,
  artifacts: Record<string, unknown>,
  requiredViews: readonly string[] = ["front", "rear", "detail"],
) {
  const { createHash } = await import("node:crypto");
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run) throw new Error("Photographer run not found");
  const saved = (run.result as Record<string, unknown>)?.photography;
  const model = archivedModelSchema.parse(artifacts);
  let photography = saved ? archivedPhotographySchema.parse(saved) : undefined;
  if (!photography) {
    const inputDirectory = await committedDirectory(resolve(DATA, directory));
    const receipt = JSON.parse(
      await readFile(resolve(inputDirectory, "photography.json"), "utf8"),
    );
    const hash = createHash("sha256")
      .update(await readFile(resolve(DATA, model.glb)))
      .digest("hex");
    if (receipt.glbSha256 !== hash)
      throw new Error("Photographs do not match the exported GLB");
    const destination = `photographs/${runId}`;
    const temporary = resolve(
      DATA,
      `photographs/.${runId}-${crypto.randomUUID()}`,
    );
    await mkdir(temporary, { recursive: true });
    try {
      for (const view of requiredViews) {
        const png = await readFile(resolve(inputDirectory, `${view}.png`));
        if (
          png.length < 24 ||
          png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
          png.readUInt32BE(16) < 512 ||
          png.readUInt32BE(20) < 512
        )
          throw new Error(`Missing or invalid photograph: ${view}`);
        const digest = createHash("sha256").update(png).digest("hex");
        if (receipt.images?.[view] !== digest)
          throw new Error(`Stale photograph: ${view}`);
        await writeFile(resolve(temporary, `${view}.png`), png);
      }
      await writeFile(
        resolve(temporary, "photography.json"),
        JSON.stringify(receipt),
      );
      await rename(temporary, resolve(DATA, destination)).catch((error) => {
        if (!["EEXIST", "ENOTEMPTY"].includes(error.code)) throw error;
      });
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
    photography = {
      runId,
      builderRunId,
      glb: model.glb,
      glbSha256: hash,
      renders: requiredViews.map((v) => `${destination}/${v}.png`),
      manifest: `${destination}/photography.json`,
    };
    await publishFiles([...photography.renders, photography.manifest]);
    await db
      .update(runs)
      .set({ result: { ...(run.result as object), photography } })
      .where(eq(runs.id, runId));
  }
  if (
    photography.builderRunId !== builderRunId ||
    photography.glb !== artifacts.glb
  )
    throw new Error("Photography belongs to a different build");
  const result = { ...artifacts, renders: photography.renders, photography };
  const [builder] = await db
    .select()
    .from(runs)
    .where(eq(runs.id, builderRunId));
  await db
    .update(runs)
    .set({ result: { ...(builder.result as object), artifacts: result } })
    .where(eq(runs.id, builderRunId));
  return result;
}
