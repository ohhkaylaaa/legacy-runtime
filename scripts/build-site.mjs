#!/usr/bin/env node
/* build-site.mjs — export docs/ into the static site/ directory.
 *
 * Sources read (and nothing else):
 *   docs/                 the manual (source of truth)
 *   docs-site/            hand-written assets, 404 page, _headers
 *   releases/artifacts/   the five published artifacts (copied verbatim)
 *
 * The build fails loudly when:
 *   - a file listed in docs/downloads.md is missing or its size/sha256
 *     does not match the published table (checksums are never regenerated,
 *     only verified);
 *   - a docs page has no site page, or a site page has no docs page;
 *   - any generated link does not resolve inside site/.
 *
 * Output is deterministic: no timestamps, no randomness. Safe to commit.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS_DIR = path.join(ROOT, "docs");
const SITE_SRC = path.join(ROOT, "docs-site");
const ARTIFACTS_DIR = path.join(ROOT, "releases", "artifacts");
const OUT = path.join(ROOT, "site");

const VERSION = "0.9.0-rc.1";
const ARCHIVED_DATE = "2025-09-15";
const EXPORT_DATE = "2025-09-17";
const SITE_NAME = "Legacy Runtime Manual";

const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' fill='%23243447'/%3E%3Ctext x='8' y='12' font-family='monospace' font-size='10' fill='%23ffffff' text-anchor='middle'%3ELR%3C/text%3E%3C/svg%3E";

/* ------------------------------------------------------------------ *
 * page inventory: docs/<md>  ->  site/<html>
 * ------------------------------------------------------------------ */

const PAGES = [
  { md: "overview.md", site: "index.html", crumb: [] },
  { md: "history.md", site: "docs/history.html", crumb: ["Historical background"] },
  { md: "restoration.md", site: "docs/restoration.html", crumb: ["Restoration notes"] },
  { md: "known-issues.md", site: "docs/known-issues.html", crumb: ["Known issues"] },
  { md: "release-history.md", site: "docs/release-history.html", crumb: ["Release history"] },
  { md: "architecture/architecture.md", site: "docs/architecture/architecture.html", crumb: ["Architecture", "Architecture"] },
  { md: "architecture/runtime-lifecycle.md", site: "docs/architecture/runtime-lifecycle.html", crumb: ["Architecture", "Runtime lifecycle"] },
  { md: "architecture/module-registry.md", site: "docs/architecture/module-registry.html", crumb: ["Architecture", "Module registry"] },
  { md: "api/runtime-api.md", site: "docs/api/runtime-api.html", crumb: ["API reference", "Runtime API"] },
  { md: "api/symbols-and-recovery.md", site: "docs/api/symbols-and-recovery.html", crumb: ["API reference", "Symbols and recovery API"] },
  { md: "migration/cpp-to-typescript.md", site: "docs/migration/cpp-to-typescript.html", crumb: ["Migration", "Migration: C++ → TypeScript"] },
  { md: "migration/compatibility-matrix.md", site: "docs/migration/compatibility-matrix.html", crumb: ["Migration", "Compatibility matrix"] },
  { md: "downloads.md", site: "docs/downloads.html", crumb: ["Files", "Downloads"] },
];

const NAV = [
  { group: "Manual", items: [
    { label: "Overview", site: "index.html" },
    { label: "Historical background", site: "docs/history.html" },
    { label: "Restoration notes", site: "docs/restoration.html" },
    { label: "Known issues", site: "docs/known-issues.html" },
    { label: "Release history", site: "docs/release-history.html" },
  ]},
  { group: "Architecture", items: [
    { label: "Architecture", site: "docs/architecture/architecture.html" },
    { label: "Runtime lifecycle", site: "docs/architecture/runtime-lifecycle.html" },
    { label: "Module registry", site: "docs/architecture/module-registry.html" },
  ]},
  { group: "API reference", items: [
    { label: "Runtime API", site: "docs/api/runtime-api.html" },
    { label: "Symbols and recovery", site: "docs/api/symbols-and-recovery.html" },
  ]},
  { group: "Migration", items: [
    { label: "C++ → TypeScript", site: "docs/migration/cpp-to-typescript.html" },
    { label: "Compatibility matrix", site: "docs/migration/compatibility-matrix.html" },
  ]},
  { group: "Files", items: [
    { label: "Downloads", site: "docs/downloads.html" },
  ]},
];

/* ------------------------------------------------------------------ *
 * small helpers
 * ------------------------------------------------------------------ */

const fail = (msg) => {
  console.error("BUILD FAILED: " + msg);
  process.exit(1);
};

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
   .replace(/"/g, "&quot;");

const sha256File = (p) =>
  crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

const stripInline = (s) =>
  s.replace(/\s*\[([^\]]+)\]\([^)]+\)/g, " $1")
   .replace(/`/g, "").replace(/\*\*/g, "").replace(/\*/g, "")
   .replace(/\s+/g, " ").trim();

const slug = (() => {
  const seen = new Map();
  return (text) => {
    const base = stripInline(text).toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "section";
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : base + "-" + n;
  };
})();

/* ------------------------------------------------------------------ *
 * markdown subset -> html
 * ------------------------------------------------------------------ */

function joinWrapped(buf) {
  // Soft-wrapped lines join with a space — except when a code span straddles
  // the break (docs/restoration.md wraps `port-status-2023-01.md` mid-span),
  // where the space would corrupt the identifier.
  let out = "";
  let ticks = 0;
  for (let i = 0; i < buf.length; i++) {
    if (i > 0) out += ticks % 2 === 1 ? "" : " ";
    out += buf[i];
    ticks += (buf[i].match(/`/g) || []).length;
  }
  return out;
}

function resolveLink(target, ctx) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return { type: "href", href: target };
  const clean = target.split("#")[0];
  if (!clean) return { type: "href", href: "#" };
  if (clean.includes("releases/artifacts/")) {
    return { type: "download", href: ctx.rootPrefix + "downloads/" + path.posix.basename(clean) };
  }
  const abs = path.posix.normalize(path.posix.join(ctx.relDir || ".", clean));
  if (abs.startsWith("../") || abs.startsWith("/")) return { type: "code" };
  if (!abs.endsWith(".md")) return { type: "code" };
  const siteTarget = "docs/" + abs.slice(0, -3) + ".html";
  return { type: "href", href: path.posix.relative(ctx.siteDir || ".", siteTarget) };
}

function inline(raw, ctx) {
  const parts = raw.split(/(`[^`]+`)/g);
  let out = "";
  for (const part of parts) {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      out += "<code>" + escapeHtml(part.slice(1, -1)) + "</code>";
      continue;
    }
    let s = escapeHtml(part);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, target) => {
      const r = resolveLink(target, ctx);
      if (r.type === "href") return `<a href="${r.href}">${text}</a>`;
      if (r.type === "download") return `<a href="${r.href}" download>${text}</a>`;
      return `<code>${text}</code>`; // repo-internal target: show it, don't link it
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");
    out += s;
  }
  return out;
}

const isBlockStart = (line) =>
  /^```/.test(line) || /^(#{1,6})\s+/.test(line) || /^-\s+/.test(line) ||
  /^\d+\.\s+/.test(line) || /^>\s?/.test(line) ||
  (/^\|/.test(line));

function parseBlocks(lines, start, end) {
  const blocks = [];
  let i = start;
  while (i < end) {
    const line = lines[i];
    if (/^\s*$/.test(line)) { i++; continue; }

    let m = line.match(/^```(\w*)\s*$/);
    if (m) {
      const lang = m[1] || "";
      const from = ++i;
      while (i < end && !/^```\s*$/.test(lines[i])) i++;
      blocks.push({ t: "code", lang, code: lines.slice(from, i).join("\n") });
      i++; // closing fence
      continue;
    }

    m = line.match(/^(#{1,6})\s+(.*)$/);
    if (m) {
      blocks.push({ t: "h", level: m[1].length, text: m[2].trim() });
      i++;
      continue;
    }

    if (/^\|/.test(line) && i + 1 < end && /^\|[\s:\-\|]+\|$/.test(lines[i + 1])) {
      const rows = [splitRow(line), splitRow(lines[i + 1])];
      i += 2;
      while (i < end && /^\|/.test(lines[i])) { rows.push(splitRow(lines[i])); i++; }
      blocks.push({ t: "table", header: rows[0], align: rows[1], rows: rows.slice(2) });
      continue;
    }

    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < end && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, "")); i++; }
      blocks.push({ t: "quote", text: joinWrapped(buf) });
      continue;
    }

    if (/^-\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const ordered = /^\d+\./.test(line);
      const re = ordered ? /^\d+\.\s+(.*)$/ : /^-\s+(.*)$/;
      const items = [];
      while (i < end) {
        const im = lines[i].match(re);
        if (!im) break;
        const buf = [im[1]];
        i++;
        while (i < end && !/^\s*$/.test(lines[i]) && !isBlockStart(lines[i])) {
          buf.push(lines[i].replace(/^\s+/, ""));
          i++;
        }
        items.push(joinWrapped(buf));
      }
      blocks.push({ t: "list", ordered, items });
      continue;
    }

    // paragraph
    const buf = [line.trim()];
    i++;
    while (i < end && !/^\s*$/.test(lines[i]) && !isBlockStart(lines[i])) {
      buf.push(lines[i].trim());
      i++;
    }
    blocks.push({ t: "p", text: joinWrapped(buf) });
  }
  return blocks;
}

function splitRow(line) {
  // split on pipes that are not inside a code span
  const cells = [];
  let cur = "";
  let ticks = 0;
  for (const ch of line.replace(/^\|/, "").replace(/\|\s*$/, "")) {
    if (ch === "`") ticks++;
    if (ch === "|" && ticks % 2 === 0) { cells.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

/* ---------------- syntax highlighting (build time) ---------------- */

const KEYWORDS = {
  ts: "const let var function return if else for while do switch case break continue new delete class extends implements import export from async await try catch finally throw typeof instanceof in of null undefined true false this void static get set readonly interface type enum namespace public private protected",
  cpp: "const static inline void int char bool long short unsigned signed float double class struct namespace using template typename auto return if else for while do switch case break continue new delete this nullptr true false throw try catch virtual override final explicit friend operator sizeof typedef enum union constexpr static_cast dynamic_cast const_cast reinterpret_cast",
  powershell: "function filter foreach if else switch while do return param begin process end try catch finally throw class import export var script global local private using",
};

const keywordRe = (lang) =>
  new RegExp("\\b(?:" + KEYWORDS[lang].split(" ").join("|") + ")\\b");

const RULES = {
  ts: [
    { re: /\/\/.*$|\/\*[\s\S]*?\*\//g, cls: "tok-com" },
    { re: /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\\n]|\\.)*`/g, cls: "tok-str" },
    { re: /\b\d+(?:\.\d+)?\b/g, cls: "tok-num" },
    { re: keywordRe("ts"), cls: "tok-kw" },
  ],
  cpp: [
    { re: /\/\/.*$|\/\*[\s\S]*?\*\//g, cls: "tok-com" },
    { re: /^\s*#\s*\w+/gm, cls: "tok-pre" },
    { re: /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, cls: "tok-str" },
    { re: /\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b/g, cls: "tok-num" },
    { re: keywordRe("cpp"), cls: "tok-kw" },
  ],
  powershell: [
    { re: /#.*$/gm, cls: "tok-com" },
    { re: /"(?:[^"`\\\n]|\\.)*"|'[^'\n]*'/g, cls: "tok-str" },
    { re: /\b\d+(?:\.\d+)?\b/g, cls: "tok-num" },
    { re: keywordRe("powershell"), cls: "tok-kw" },
  ],
};

function highlight(code, lang) {
  const rules = RULES[lang];
  if (!rules) return escapeHtml(code);
  const combined = new RegExp(rules.map((r) => "(" + r.re.source + ")").join("|"), "gm");
  let out = "";
  let last = 0;
  let m;
  while ((m = combined.exec(code)) !== null) {
    if (m[0].length === 0) { combined.lastIndex++; continue; }
    out += escapeHtml(code.slice(last, m.index));
    const gi = m.slice(1).findIndex((g) => g !== undefined);
    out += `<span class="${rules[gi].cls}">${escapeHtml(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + escapeHtml(code.slice(last));
}

/* ---------------- blocks -> html ---------------- */

function renderBlocks(blocks, ctx, opts = {}) {
  const out = [];
  const headings = [];
  const plain = [];

  for (const b of blocks) {
    switch (b.t) {
      case "h": {
        const id = slug(b.text);
        headings.push({ id, text: stripInline(b.text) });
        plain.push(stripInline(b.text));
        out.push(`<h${b.level} id="${id}">${inline(b.text, ctx)}</h${b.level}>`);
        break;
      }
      case "p":
        plain.push(stripInline(b.text));
        out.push(`<p>${inline(b.text, ctx)}</p>`);
        break;
      case "code":
        plain.push(b.code);
        out.push(
          `<pre><code${b.lang ? ` class="language-${b.lang}"` : ""}>` +
          highlight(b.code, b.lang) + `</code></pre>`
        );
        break;
      case "quote":
        plain.push(stripInline(b.text));
        out.push(`<blockquote><p>${inline(b.text, ctx)}</p></blockquote>`);
        break;
      case "list": {
        b.items.forEach((it) => plain.push(stripInline(it)));
        const tag = b.ordered ? "ol" : "ul";
        out.push(`<${tag}>` + b.items.map((it) => `<li>${inline(it, ctx)}</li>`).join("") + `</${tag}>`);
        break;
      }
      case "table": {
        const isChecksum =
          opts.checksumTable &&
          b.header.length >= 3 &&
          stripInline(b.header[0]) === "file" &&
          stripInline(b.header[1]) === "bytes";
        const align = b.header.map((_, c) => {
          const a = (b.align[c] || "").trim();
          if (a.startsWith(":") && a.endsWith(":")) return "center";
          if (a.endsWith(":")) return "right";
          return "";
        });
        const style = (c) => (align[c] ? ` style="text-align:${align[c]}"` : "");
        plain.push(b.header.map(stripInline).join(" "));
        b.rows.forEach((r) => plain.push(r.map(stripInline).join(" ")));

        const head =
          "<tr>" +
          b.header.map((c, n) => `<th${style(n)}>${inline(c, ctx)}</th>`).join("") +
          (isChecksum ? `<th style="text-align:center">get</th>` : "") +
          "</tr>";
        const body = b.rows
          .map((r) => {
            let cells = r
              .map((c, n) => `<td${style(n)}>${inline(c, ctx)}</td>`)
              .join("");
            if (isChecksum) {
              const name = stripInline(r[0]);
              cells +=
                `<td class="dl"><a href="${ctx.rootPrefix}downloads/${name}" ` +
                `download>download</a></td>`;
            }
            return `<tr>${cells}</tr>`;
          })
          .join("");
        out.push(
          `<div class="tbl-wrap"><table><thead>${head}</thead>` +
          `<tbody>${body}</tbody></table></div>`
        );
        break;
      }
    }
  }
  return { html: out.join("\n"), headings, plain: plain.join("\n") };
}

/* ------------------------------------------------------------------ *
 * page chrome
 * ------------------------------------------------------------------ */

function navHtml(activeSite) {
  return NAV.map((g) => {
    const items = g.items
      .map((it) => {
        const cls = it.site === activeSite ? ' class="active"' : "";
        const rel = path.posix.relative(
          path.posix.dirname(activeSite),
          it.site
        );
        return `<li><a href="${rel}"${cls}>${escapeHtml(it.label)}</a></li>`;
      })
      .join("");
    return (
      `<div class="nav-group">${escapeHtml(g.group)}</div>` +
      `<ul class="nav-list">${items}</ul>`
    );
  }).join("\n");
}

function shell({ sitePath, title, description, crumbHtml, contentHtml }) {
  const depth = sitePath.split("/").length - 1;
  const prefix = "../".repeat(depth);
  const crumb = crumbHtml
    ? `<div class="breadcrumb">${crumbHtml}</div>\n`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} — ${SITE_NAME}</title>
<meta name="generator" content="legacy-runtime docs export">
${description ? `<meta name="description" content="${escapeHtml(description)}">\n` : ""}<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="${prefix}assets/site.css">
</head>
<body>
<header class="site-header">
  <button class="nav-toggle" aria-expanded="false" aria-label="Toggle navigation">Menu ☰</button>
  <a class="site-title" href="${prefix}index.html">Legacy Runtime<span class="sub">developer manual</span></a>
  <div class="hdr-right">
    <span class="ver-chip">${VERSION}</span>
    <span class="arch-stamp">archived</span>
  </div>
</header>

<div class="layout">
  <aside class="sidebar">
    <div class="search-block">
      <label for="search-input">Search the manual</label>
      <input id="search-input" type="search" placeholder="e.g. recovery, KI-3, registry" autocomplete="off">
      <div id="search-results"></div>
    </div>
${navHtml(sitePath)}
    <div class="sidebar-note">Static export of the archived
      <code>legacy-runtime</code> repository docs. Version ${VERSION},
      frozen ${ARCHIVED_DATE}.</div>
  </aside>

  <main class="content">
${crumb}${contentHtml}
    <footer class="site-footer">
      ${SITE_NAME} ${VERSION} · exported ${EXPORT_DATE} · repository
      archived ${ARCHIVED_DATE} — no further updates.<br>
      Published artifacts and their checksums:
      <a href="${prefix}docs/downloads.html">Downloads</a>.
      Where this manual and the code disagree, the code wins.
    </footer>
  </main>
</div>

<script src="${prefix}assets/search-index.js"></script>
<script src="${prefix}assets/site.js"></script>
</body>
</html>
`;
}

/* ------------------------------------------------------------------ *
 * downloads data (parsed from docs/downloads.md, verified on disk)
 * ------------------------------------------------------------------ */

function loadArtifactTable() {
  const md = fs.readFileSync(path.join(DOCS_DIR, "downloads.md"), "utf8");
  const rows = [];
  const re = /^\|\s*`([^`]+)`\s*\|\s*(\d+)\s*\|\s*`([0-9a-f]{64})`\s*\|\s*$/gm;
  let m;
  while ((m = re.exec(md)) !== null) {
    rows.push({ name: m[1], bytes: Number(m[2]), sha256: m[3] });
  }
  if (rows.length !== 5) fail(`docs/downloads.md: expected 5 artifact rows, found ${rows.length}`);

  const onDisk = fs.readdirSync(ARTIFACTS_DIR).sort();
  const listed = rows.map((r) => r.name).sort();
  if (JSON.stringify(onDisk) !== JSON.stringify(listed)) {
    fail(`artifact set mismatch\n  on disk: ${onDisk.join(", ")}\n  listed:  ${listed.join(", ")}`);
  }

  for (const row of rows) {
    const p = path.join(ARTIFACTS_DIR, row.name);
    const stat = fs.statSync(p);
    if (stat.size !== row.bytes) {
      fail(`${row.name}: size ${stat.size} != published ${row.bytes} — refusing to publish`);
    }
    const hash = sha256File(p);
    if (hash !== row.sha256) {
      fail(`${row.name}: sha256 ${hash} != published ${row.sha256} — refusing to publish`);
    }
  }
  return rows;
}

/* ------------------------------------------------------------------ *
 * build
 * ------------------------------------------------------------------ */

function listMarkdown(dir, prefix = "") {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = prefix ? prefix + "/" + e.name : e.name;
    if (e.isDirectory()) out.push(...listMarkdown(path.join(dir, e.name), rel));
    else if (e.name.endsWith(".md")) out.push(rel);
  }
  return out;
}

function main() {
  console.log("legacy-runtime docs export");
  console.log("  root: " + ROOT);

  /* 1. verify published checksums before anything is copied */
  const artifacts = loadArtifactTable();
  console.log(`  artifacts: ${artifacts.length} verified against docs/downloads.md (size + sha256)`);

  /* 2. page inventory must match docs/ exactly */
  const mdFiles = listMarkdown(DOCS_DIR);
  const mapped = PAGES.map((p) => p.md).sort();
  if (JSON.stringify(mdFiles) !== JSON.stringify(mapped)) {
    fail(`page inventory mismatch\n  docs/:    ${mdFiles.join(", ")}\n  mapped:   ${mapped.join(", ")}`);
  }
  const navSites = NAV.flatMap((g) => g.items.map((i) => i.site));
  for (const p of PAGES) {
    if (!navSites.includes(p.site)) fail(`${p.site} missing from NAV`);
  }
  console.log(`  pages: ${PAGES.length} (inventory matches docs/)`);

  /* 3. fresh output directory */
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, "assets"), { recursive: true });
  fs.mkdirSync(path.join(OUT, "downloads"), { recursive: true });

  /* 4. static bits */
  for (const f of fs.readdirSync(path.join(SITE_SRC, "assets"))) {
    fs.copyFileSync(path.join(SITE_SRC, "assets", f), path.join(OUT, "assets", f));
  }
  for (const f of fs.readdirSync(path.join(SITE_SRC, "static"))) {
    fs.copyFileSync(path.join(SITE_SRC, "static", f), path.join(OUT, f));
  }
  console.log("  copied: docs-site assets + 404/_headers");

  /* 5. artifacts -> site/downloads (byte-identical copies; never rebuilt) */
  for (const a of artifacts) {
    const src = path.join(ARTIFACTS_DIR, a.name);
    const dst = path.join(OUT, "downloads", a.name);
    fs.copyFileSync(src, dst);
    if (sha256File(dst) !== a.sha256) fail(`copy checksum drift: ${a.name}`);
  }
  console.log(`  copied: ${artifacts.length} artifacts -> site/downloads (byte-identical)`);

  /* 6. render pages */
  const searchIndex = [];
  const written = [];

  for (const page of PAGES) {
    const mdPath = path.join(DOCS_DIR, page.md);
    const md = fs.readFileSync(mdPath, "utf8");
    const siteDir = path.posix.dirname(page.site);
    const depth = page.site.split("/").length - 1;
    const ctx = {
      relDir: path.posix.dirname(page.md),
      siteDir: siteDir === "." ? "" : siteDir,
      rootPrefix: "../".repeat(depth),
      isDownloads: page.md === "downloads.md",
    };

    const lines = md.replace(/\r\n/g, "\n").split("\n");
    const blocks = parseBlocks(lines, 0, lines.length);
    const { html, headings, plain } = renderBlocks(blocks, ctx, {
      checksumTable: ctx.isDownloads,
    });

    const firstH1 = blocks.find((b) => b.t === "h" && b.level === 1);
    const title = firstH1 ? stripInline(firstH1.text) : page.site;
    const firstP = blocks.find((b) => b.t === "p");
    const description = firstP ? stripInline(firstP.text).slice(0, 155) : "";

    let content = html;

    /* breadcrumb */
    let crumbHtml = "";
    if (page.crumb.length > 0) {
      const prefixLink = `<a href="${ctx.rootPrefix}index.html">Manual</a>`;
      const parts = [prefixLink];
      for (let i = 0; i < page.crumb.length; i++) {
        parts.push(
          i === page.crumb.length - 1
            ? `<span>${escapeHtml(page.crumb[i])}</span>`
            : `<span>${escapeHtml(page.crumb[i])}</span>`
        );
      }
      crumbHtml = parts.join(" › ");
    }

    /* index: archival notice right under the h1 */
    if (page.site === "index.html") {
      const notice =
        `<div class="notice"><b>Archived manual.</b> This site is a static ` +
        `export of the documentation in the <code>legacy-runtime</code> ` +
        `repository, frozen at version ${VERSION} on ${ARCHIVED_DATE}. ` +
        `No further updates. Contents are as published; where the manual ` +
        `and the code disagree, the code wins — and the disagreement is ` +
        `probably filed under <a href="docs/known-issues.html">known ` +
        `issues</a>.</div>`;
      const at = content.indexOf("</h1>");
      content = at === -1 ? notice + content : content.slice(0, at + 5) + "\n" + notice + content.slice(at + 5);
    }

    /* downloads: primary-artifact feature block under the h1 */
    if (ctx.isDownloads) {
      const primary = artifacts.find((a) => a.name.startsWith("artifact-0x3cI0"));
      const kib = (primary.bytes / 1024).toFixed(1);
      const feature =
        `<div class="primary-dl">` +
        `<div class="pd-label">Primary release artifact · ${VERSION}</div>` +
        `<div class="pd-name">${escapeHtml(primary.name)}</div>` +
        `<div class="pd-meta"><span><b>size:</b> ${primary.bytes.toLocaleString("en-US")} bytes (${kib} KiB)</span>` +
        `<span><b>kind:</b> source package (zip)</span></div>` +
        `<div class="pd-meta"><b>sha256:</b><br><span class="sha">${primary.sha256}</span></div>` +
        `<p style="margin:10px 0 0"><a class="dl-btn" href="../downloads/${primary.name}" download>Download ${primary.name}</a></p>` +
        `</div>`;
      const at = content.indexOf("</h1>");
      content = at === -1 ? feature + content : content.slice(0, at + 5) + "\n" + feature + content.slice(at + 5);
    }

    const doc = shell({
      sitePath: page.site,
      title,
      description,
      crumbHtml,
      contentHtml: content,
    });

    const outFile = path.join(OUT, page.site);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, doc);
    written.push(page.site);

    searchIndex.push({
      u: page.site,
      t: title,
      s: page.crumb[0] || "Manual",
      h: headings.map((x) => x.text),
      b: plain.replace(/\s+/g, " ").trim(),
    });
  }

  /* 7. search index */
  fs.writeFileSync(
    path.join(OUT, "assets", "search-index.js"),
    "/* generated by scripts/build-site.mjs — do not edit */\n" +
      "window.LR_SEARCH = " + JSON.stringify(searchIndex) + ";\n"
  );
  console.log(`  rendered: ${written.length} pages + search index`);

  /* 8. link check over everything we generated */
  const htmlFiles = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".html")) htmlFiles.push(p);
    }
  })(OUT);

  let checked = 0;
  const broken = [];
  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, "utf8");
    const rel = path.relative(OUT, file).replace(/\\/g, "/");
    for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const target = m[1];
      if (/^(https?:|mailto:|data:|#)/.test(target)) continue;
      checked++;
      const clean = target.split("#")[0];
      if (!clean) continue;
      const abs = path.posix.normalize(path.posix.join(path.posix.dirname(rel), clean));
      if (!fs.existsSync(path.join(OUT, abs))) broken.push(`${rel} -> ${target}`);
    }
  }
  if (broken.length) {
    console.error("broken links:");
    for (const b of broken) console.error("  " + b);
    fail(`${broken.length} broken link(s)`);
  }
  console.log(`  links: ${checked} checked, 0 broken`);

  const totalBytes = (function sum(dir) {
    let n = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      n += e.isDirectory() ? sum(p) : fs.statSync(p).size;
    }
    return n;
  })(OUT);

  console.log(
    `BUILD OK: ${htmlFiles.length} html, ${artifacts.length} downloads, ` +
      `${(totalBytes / 1024).toFixed(1)} KiB total -> site/`
  );
}

main();
