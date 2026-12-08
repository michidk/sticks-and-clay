import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { inArray } from "drizzle-orm";
import { db } from "../db/client";
import { jobs } from "../db/schema";
import { versionSourceBundle, writeVersionSourceBundle } from "./source-bundle.server";
import { pruneStorage } from "./storage-gc.server";

const integration = process.env.TEST_DATABASE === "1" ? test : test.skip;
integration("storage cleanup removes only superseded, regenerable or duplicate bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "storage-gc-"));
  const done = crypto.randomUUID(), failed = crypto.randomUUID(), legacy = crypto.randomUUID();
  const r1 = crypto.randomUUID(), r2 = crypto.randomUUID();
  const put = async (key: string, bytes: Uint8Array | string) => {
    await mkdir(dirname(join(root, key)), { recursive: true });
    await writeFile(join(root, key), bytes);
  };
  const exists = (key: string) => stat(join(root, key)).then(() => true, () => false);
  const blend = randomBytes(80_000), texture = randomBytes(70_000);
  try {
    await db.insert(jobs).values([
      { id: done, kind: "model", targetId: "v", status: "done" },
      { id: failed, kind: "model", targetId: "v", status: "failed" },
      { id: crypto.randomUUID(), kind: "model", targetId: "v", status: "done", checkpoint: { workspace: legacy, note: `models/v/${legacy}/iteration-0/keep.png` } },
    ]);
    await put(`models/v/${done}/iteration-0/asset.glb`, blend);
    await put(`models/v/${done}/iteration-0/.published/a/asset.glb`, blend);
    await put(`models/v/${done}/photography-0/front.png`, "photo");
    await put(`models/v/${done}/concept/target.png`, "target");
    await put(`models/v/${failed}/iteration-0/asset.glb`, blend);
    await put(`models/v/${legacy}/iteration-0/keep.png`, "referenced");
    await put(`models/v/${legacy}/iteration-0/source.blend`, blend);
    await put(`versions/${r1}/build-manifest.json`, "{}");
    await put(`versions/${r1}/asset.py`, "print('lamp')");
    await put(`versions/${r1}/source.blend`, blend);
    await put(`versions/${r1}/textures/source-a.png`, texture);
    await put(`versions/${r1}/textures/a.png`, texture);
    await writeVersionSourceBundle(join(root, "versions", r1), join(root, "versions", r1, "source-bundle.zip"));
    const bundle = await readFile(join(root, "versions", r1, "source-bundle.zip"));
    await put(`versions/${r2}/build-manifest.json`, "{}");
    await put(`versions/${r2}/source.blend`, blend);
    await put(`versions/${r2}/source-bundle.zip`, "stale bundle from an older layout");
    await put(`versions/.${r1}-interrupted/asset.glb`, "partial");

    // Workspaces younger than a day are left alone.
    expect((await pruneStorage({ root })).workspaces).toBe(0);
    const later = Date.now() + 2 * 24 * 60 * 60 * 1000;
    const preview = await pruneStorage({ root, now: later });
    expect(await exists(`models/v/${done}/iteration-0/asset.glb`)).toBe(true);
    expect(preview).toMatchObject({ apply: false, workspaces: 3, temporaries: 1, bundles: 1, linked: 2 });

    const report = await pruneStorage({ root, now: later, apply: true });
    expect(report).toMatchObject({ workspaces: 3, temporaries: 1, bundles: 1, linked: 2 });
    expect(report.freedBytes).toBeGreaterThan(3 * blend.length);
    expect(await exists(`models/v/${done}/iteration-0`)).toBe(false);
    expect(await exists(`models/v/${done}/photography-0`)).toBe(false);
    expect(await exists(`models/v/${done}/concept/target.png`)).toBe(true);
    expect(await exists(`models/v/${failed}/iteration-0/asset.glb`)).toBe(true);
    expect(await exists(`models/v/${legacy}/iteration-0/keep.png`)).toBe(true);
    expect(await exists(`models/v/${legacy}/iteration-0/source.blend`)).toBe(false);
    expect(await exists(`versions/.${r1}-interrupted`)).toBe(false);
    expect(await exists(`versions/${r1}/source-bundle.zip`)).toBe(false);
    expect(await exists(`versions/${r2}/source-bundle.zip`)).toBe(true);
    const [a, b, c] = await Promise.all([`versions/${r1}/source.blend`, `versions/${r2}/source.blend`, `versions/${r1}/textures/a.png`].map((key) => stat(join(root, key))));
    expect(a!.ino).toBe(b!.ino);
    expect(c!.ino).toBe((await stat(join(root, `versions/${r1}/textures/source-a.png`))).ino);
    expect(Buffer.from(await (await versionSourceBundle(join(root, "versions", r1))).arrayBuffer()).equals(bundle)).toBe(true);
    expect(await pruneStorage({ root, now: later, apply: true })).toMatchObject({ workspaces: 0, temporaries: 0, bundles: 0, linked: 0, freedBytes: 0 });
  } finally {
    await db.delete(jobs).where(inArray(jobs.targetId, ["v"]));
    await rm(root, { recursive: true, force: true });
  }
});
