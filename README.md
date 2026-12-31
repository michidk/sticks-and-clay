<!-- markdownlint-disable MD033 -->
<p align="center">
  <img src="public/brand/sticks-and-clay-lockup-v2.png" alt="Sticks & Clay" width="440">
</p>

<p align="center">
  <strong>An AI asset-generation pipeline with a human in the loop.</strong><br>
  Approve the design, approve the target, review every build. Agents write
  Blender code, judges inspect the renders, and you decide what ships.
</p>

<p align="center">
  <a href="#-quick-start">Quick start</a>
  &nbsp;·&nbsp;
  <a href="#-connect-your-agent-over-mcp">MCP</a>
</p>

<p align="center">
<a href="https://github.com/michidk/sticks-and-clay/actions/workflows/verify.yml">
<img alt="Verify" src="https://github.com/michidk/sticks-and-clay/actions/workflows/verify.yml/badge.svg"></a>
<a href="https://github.com/michidk/sticks-and-clay/actions/workflows/image.yml">
<img alt="Image" src="https://github.com/michidk/sticks-and-clay/actions/workflows/image.yml/badge.svg"></a>
<a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
</p>

---

## 🧱 What it is

Sticks & Clay is a self-hosted workshop for creating cohesive collections of
3D models, graphics, SVG artwork, pixel art, CAD parts, PBR materials, and
sprites rendered from 3D. Describe what you want, add references, and review
the results before deciding what to keep.

<p align="center">
  <a href=".github/images/model-review.png">
    <img src=".github/images/model-review.png"
      alt="A sculpted evergreen in the 3D viewer, with build history, a 65/100 review, and findings to address"
      width="1000">
  </a>
</p>

You can inspect models in 3D, request changes, fork variations, and download
the finished assets with editable source files. Each asset keeps its versions,
reviews, renders, and estimated costs, so you can return to an earlier attempt.

## 🔁 How it works

1. **Describe your collection.** Create a project with a brief and optional
   reference images. Review the design, revise it, and approve it when it fits.
2. **Choose what to make.** Add asset ideas and start a batch. You can generate
   concept mockups first to establish a shared look.
3. **Approve the visual target.** Review an image of the intended asset before
   construction. You can request changes or explicitly skip this step.
   Raster graphics generate the final image directly.
4. **Review the result.** The app builds the asset and checks its renders
   against your design. Inspect the result and review findings, then accept it,
   request another iteration, or fork a variant. A build completed with issues
   still needs your judgment.
5. **Export.** Download individual files or a ZIP of accepted assets.

<p align="center">
  <img src=".github/images/design-chat.png"
    alt="Design conversation with saved revisions and an approved reference"
    width="800">
</p>

## ✨ Features

| Make | What you get |
| --- | --- |
| 3D models | Interactive previews, GLB exports, Blender files, and editable Python source |
| Graphics and SVG | Raster images or editable vector icons, logos, and illustrations |
| Pixel art | Editable pixel grids, palette controls, animation, and layered sprite sheets |
| CAD parts | Editable CadQuery source with STEP, STL, and GLB exports |
| PBR materials | Material previews and texture maps for game-engine workflows |
| Sprites from 3D | Directional and animated sprite sheets with Unity and Godot import descriptions |

- Bring an existing file or a saved version as the starting point for an asset.
- Keep collections consistent with shared designs, palettes, and references.
- Select parts in the model viewer and attach images to a change request.
- See what needs you across projects in the Inbox: finished versions to accept, failures to resume, and running work.
- Resume interrupted jobs and inspect costs, including failed attempts.

<p align="center">
  <img src=".github/images/inbox.png"
    alt="Inbox listing assets to decide on, failures to fix and running work across projects"
    width="800">
</p>

## 🚀 Quick start

On Linux, macOS, or WSL, install Bun 1.4+, Node 24+, Python 3.11+, Blender 4.5
LTS, and Docker. The lockfile pins JavaScript dependencies; Python
dependencies are pinned in `blender/requirements.txt` and `cad/requirements.txt`.

```sh
bun install --frozen-lockfile
cp .env.example .env
python3 -m venv .venv
.venv/bin/python -m pip install -r blender/requirements.txt
python3 -m venv .venv-cad
.venv-cad/bin/python -m pip install -r cad/requirements.txt
```

Edit `.env` privately. Set `EVE_PASSWORD` to a random secret of at least 32
characters. Set `OPENAI_API_KEY` and `OPENAI_BASE_URL` for your provider, or
use an existing Codex provider configuration. To honour requested image quality
and size, set `OPENAI_IMAGES_API_KEY` and choose the OpenAI API image provider in
Settings → General. The app, worker, and Eve must
use the same credentials and storage settings. Set `BLENDER_BIN` if Blender is
outside your `PATH`.

Start PostgreSQL, apply migrations, and start the background services:

```sh
docker compose -p studio up -d --wait
bun run db:migrate
bun run services
```

Leave the supervisor running. In another terminal, start the web app:

```sh
bun run dev --port 3000
```

Open <http://localhost:3000> and create your first project. Describe a small
collection, add references if you have them, and approve the design before
starting your first asset.

On Windows, use WSL for the service launcher. See
[development and operations](docs/development.md) for troubleshooting,
container deployment, storage, and persistence.

> [!WARNING]
> Generation calls paid providers, and generated Blender scripts run with the
> service user's filesystem permissions. Sticks & Clay is a single-owner
> workshop: keep the web UI behind authentication when deployed and keep Eve
> and Blender on loopback. Keep MCP on loopback or a private network too.

## 🤖 Connect your agent over MCP

You can also use the workshop from Claude Code, Codex, ChatGPT, or another MCP
client. The built-in server exposes 52 tools for projects, assets, generation,
review, downloads, and settings. Your agent should show you designs and visual
targets and wait for your approval before proceeding.

With the app running locally:

```sh
claude mcp add --transport http --scope user sticks-and-clay http://127.0.0.1:3000/api/mcp
codex mcp add sticks-and-clay --url http://127.0.0.1:3000/api/mcp
```

In Settings → MCP server, choose the access level and review tool activity. MCP has no
login of its own; use it on localhost or a private network. See
[MCP setup](docs/mcp.md) for client configuration and deployment options.

## 📄 License

[MIT](LICENSE). Third-party prompt references keep their
[attribution and license notices](prompts/references/SOURCES.md).
