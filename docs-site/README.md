# docs-site — sources for the static manual export

This directory holds the hand-written parts of the documentation website
(stylesheet, behaviour, 404 page, response-header config). The HTML pages
themselves are generated from `docs/` by the build script.

## Building

```
node scripts/build-site.mjs
```

- Requires Node 16+; **no npm packages, no network access**.
- Regenerates the whole of `site/` from scratch (the directory is wiped
  and re-created each run, so it is safe to commit the output).
- The build fails (non-zero exit) if:
  - a file listed in `docs/downloads.md` is missing from
    `releases/artifacts/`, or its size or SHA-256 does not match the
    table (i.e. the published checksums are wrong);
  - any generated page contains a link that does not resolve inside
    `site/`.

## Output

`site/` is a fully self-contained static website:

```
site/
  index.html                 ← docs/overview.md
  docs/…                     ← the 13 manual pages, mirroring docs/
  downloads/                 ← byte-identical copies of the five published
                                artifacts (the only way download links can
                                work without the rest of the repository)
  assets/                    ← site.css, site.js, search-index.js
  404.html, _headers         ← Cloudflare Pages bits
```

Nothing outside `docs/`, `docs-site/`, and `releases/artifacts/` is read
by the build.

## Deploying to Cloudflare Pages

No paid services, no build dependencies. Either mode works:

**Direct upload (site independent of the GitHub repository):**
1. Cloudflare dashboard → Workers & Pages → Create → Pages →
   *Upload assets*.
2. Upload the **`site/`** directory (drag-and-drop or Wrangler:
   `npx wrangler pages deploy site --project-name legacy-runtime-docs`).
3. Done — every link and download is relative, so the folder is portable.

**Git integration:**
- Build command: *(leave empty — the output is committed)*
  or `node scripts/build-site.mjs` if you prefer rebuilding on push.
- **Build output directory: `site`**

## Notes

- `site/downloads/*` are copies, not new artifacts: each copy is
  byte-identical to `releases/artifacts/` (the build verifies the
  SHA-256 before copying and refuses to publish on mismatch). The
  canonical files stay in `releases/artifacts/`.
- The build embeds no timestamps; running it twice produces identical
  output (except the zip copies, which are byte copies anyway).
- This directory and `site/` are documentation tooling only; the build
  reads `docs/` and `releases/artifacts/` and writes only `site/`. No
  source tree, artifact, or published checksum is modified.
