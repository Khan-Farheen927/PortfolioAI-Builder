import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Upload } from '../models/Upload.js';
import { BlogPost } from '../models/BlogPost.js';
import { TEMPLATE_CATALOGUE, normalizeTemplateId } from '../utils/portfolioDefaults.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_PUBLIC_DIR = path.resolve(__dirname, '../../../client/public');
const UPLOAD_ID_RX = /\/api\/uploads\/([a-f0-9]{24})/gi;
const LOCAL_IMAGE_RX = /^\/images\/([a-zA-Z0-9._-]+\.(?:png|jpe?g|webp|svg))$/i;

/* ------------------------------------------------------------------ */
/* Zero-dependency PKZIP Archive Builder (Deflate + CRC-32)            */
/* ------------------------------------------------------------------ */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (buf) => {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const dosDateTime = (date = new Date()) => {
  const year = Math.max(1980, date.getUTCFullYear());
  const dosTime =
    ((date.getUTCHours() & 0x1f) << 11) |
    ((date.getUTCMinutes() & 0x3f) << 5) |
    ((date.getUTCSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getUTCMonth() + 1) & 0x0f) << 5) |
    (date.getUTCDate() & 0x1f);
  return { dosTime, dosDate };
};

/**
 * Packs an array of `{ name: string, data: Buffer, store?: boolean }` entries
 * into a standard PKZIP 2.0 archive Buffer readable by Windows Explorer,
 * macOS Archive Utility, `unzip`, and Python `zipfile`.
 */
export const createZipBuffer = (entries = []) => {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;
  const { dosTime, dosDate } = dosDateTime();

  for (const entry of entries) {
    const cleanName = String(entry.name || '').replace(/^\/+/, '').replace(/\\/g, '/');
    const nameBuf = Buffer.from(cleanName, 'utf8');
    const rawData = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data || ''), 'utf8');
    const checksum = crc32(rawData);

    const shouldCompress = !entry.store && rawData.length > 64;
    const deflated = shouldCompress ? zlib.deflateRawSync(rawData, { level: 9 }) : rawData;
    const useDeflate = shouldCompress && deflated.length < rawData.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? deflated : rawData;

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, payload);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset of local header

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
};

/* ------------------------------------------------------------------ */
/* Template Visual Style Tokens (mirrors client templateStyles.js)     */
/* ------------------------------------------------------------------ */
const STYLE_TOKENS = {
  paper: {
    bg: '#ffffff',
    surface: '#f7f7f4',
    surfaceAccent: '#f0efea',
    ink: '#111418',
    muted: '#5c6672',
    line: '#e4e4dd',
    accentInk: '#ffffff',
    radius: '12px',
    shadow: '0 2px 8px rgba(16, 24, 40, 0.05)',
  },
  noir: {
    bg: '#0a0a0b',
    surface: '#141416',
    surfaceAccent: '#1c1c20',
    ink: '#f4f4f1',
    muted: '#a3a3aa',
    line: '#26262b',
    accentInk: '#0a0a0b',
    radius: '10px',
    shadow: '0 20px 44px -28px rgba(0, 0, 0, 0.9)',
  },
  glass: {
    bg: 'linear-gradient(140deg, #eef2ff 0%, #fdf2f8 46%, #ecfeff 100%)',
    surface: 'rgba(255, 255, 255, 0.72)',
    surfaceAccent: 'rgba(255, 255, 255, 0.52)',
    ink: '#121826',
    muted: '#4b5568',
    line: 'rgba(148, 163, 184, 0.35)',
    accentInk: '#ffffff',
    radius: '20px',
    shadow: '0 24px 54px -32px rgba(49, 46, 129, 0.35)',
  },
  obsidian: {
    bg: 'radial-gradient(120% 80% at 10% 0%, #1b1740 0%, #0b0b16 52%, #06060c 100%)',
    surface: 'rgba(255, 255, 255, 0.06)',
    surfaceAccent: 'rgba(255, 255, 255, 0.1)',
    ink: '#f5f3ff',
    muted: '#b7b1d1',
    line: 'rgba(255, 255, 255, 0.14)',
    accentInk: '#ffffff',
    radius: '18px',
    shadow: '0 26px 56px -32px rgba(99, 102, 241, 0.45)',
  },
  neumorph: {
    bg: '#eaeef3',
    surface: '#f1f5f9',
    surfaceAccent: '#e2e8f0',
    ink: '#1f2a37',
    muted: '#5f6b7c',
    line: 'rgba(148, 163, 184, 0.38)',
    accentInk: '#ffffff',
    radius: '22px',
    shadow: '8px 8px 20px rgba(163, 177, 198, 0.45), -6px -6px 16px rgba(255, 255, 255, 0.85)',
  },
  brutal: {
    bg: '#f7f4ec',
    surface: '#fffdf6',
    surfaceAccent: '#ffe9a8',
    ink: '#0d0d0d',
    muted: '#464646',
    line: '#0d0d0d',
    accentInk: '#ffffff',
    radius: '0px',
    shadow: '5px 5px 0 #0d0d0d',
    borderWidth: '2px',
  },
  cinematic: {
    bg: 'linear-gradient(180deg, #0b0c0d 0%, #08090a 60%, #101010 100%)',
    surface: '#131416',
    surfaceAccent: '#1a1b1e',
    ink: '#f3eee5',
    muted: '#a8a196',
    line: '#2b2c2f',
    accentInk: '#0b0c0d',
    radius: '6px',
    shadow: '0 32px 64px -40px rgba(0, 0, 0, 0.95)',
  },
  editorial: {
    bg: '#faf7f1',
    surface: '#fffdf9',
    surfaceAccent: '#f2ece0',
    ink: '#1b1714',
    muted: '#6a6157',
    line: '#e0d7c6',
    accentInk: '#ffffff',
    radius: '4px',
    shadow: '0 1px 3px rgba(27, 23, 20, 0.06)',
  },
  neon: {
    bg: 'radial-gradient(120% 90% at 20% 0%, #111a3d 0%, #070a18 55%, #04050c 100%)',
    surface: 'rgba(17, 22, 47, 0.85)',
    surfaceAccent: 'rgba(30, 39, 82, 0.72)',
    ink: '#eef4ff',
    muted: '#a7b1d8',
    line: 'rgba(120, 168, 255, 0.24)',
    accentInk: '#ffffff',
    radius: '16px',
    shadow: '0 0 40px -18px rgba(86, 133, 255, 0.55)',
  },
  monochrome: {
    bg: '#ffffff',
    surface: '#f5f5f4',
    surfaceAccent: '#ebebe9',
    ink: '#0a0a0a',
    muted: '#525252',
    line: '#171717',
    accentInk: '#ffffff',
    radius: '0px',
    shadow: 'none',
  },
};

const LEGACY_OVERRIDES = {
  developer: { style: 'paper', layout: 'stack', accent: '#2563eb', font: 'sans' },
  dark: { style: 'noir', layout: 'split', accent: '#8ab4f8', font: 'sans' },
  designer: { style: 'editorial', layout: 'gallery', accent: '#8a4b32', font: 'serif' },
  student: { style: 'paper', layout: 'stack', accent: '#2f6f8f', font: 'sans' },
  freelancer: { style: 'paper', layout: 'bento', accent: '#215b7a', font: 'sans' },
  executive: {
    style: 'cinematic',
    layout: 'split',
    accent: '#8a6a3b',
    font: 'serif',
    tokens: {
      bg: '#0f172a',
      surface: '#16233b',
      surfaceAccent: '#1e2f4d',
      ink: '#f4f1ea',
      muted: '#cbd5e1',
      line: 'rgba(244, 241, 234, 0.16)',
      accentInk: '#ffffff',
      radius: '8px',
      shadow: '0 20px 40px -24px rgba(0,0,0,0.65)',
    },
  },
};

const escapeHtml = (value = '') =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const safeHref = (raw = '') => {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('./') || trimmed.startsWith('../') || trimmed.startsWith('#')) return trimmed;
  return '';
};

const extFromMime = (mime = '') => {
  const m = String(mime).toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  return 'jpg';
};

const resolveTemplateVisuals = (portfolio) => {
  const canonicalId = normalizeTemplateId(portfolio?.templateId) || 'developer';
  const entry = TEMPLATE_CATALOGUE.find((t) => t.id === canonicalId) || TEMPLATE_CATALOGUE[0];
  const legacy = LEGACY_OVERRIDES[canonicalId];
  const styleId = legacy?.style || entry?.style || 'paper';
  const layoutId = legacy?.layout || entry?.layout || 'stack';
  const baseTokens = legacy?.tokens || STYLE_TOKENS[styleId] || STYLE_TOKENS.paper;
  const accent = portfolio?.theme?.accent || legacy?.accent || entry?.accent || '#6d28d9';
  const fontChoice = portfolio?.theme?.font || legacy?.font || entry?.font || 'sans';
  const density = portfolio?.theme?.density || 'comfortable';

  const fontStack =
    fontChoice === 'serif'
      ? 'Georgia, "Iowan Old Style", "Times New Roman", serif'
      : fontChoice === 'mono'
        ? '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
        : 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  return {
    id: canonicalId,
    name: entry?.name || 'Portfolio',
    layoutId,
    styleId,
    accent,
    fontStack,
    density,
    tokens: baseTokens,
  };
};

/**
 * Collects all uploaded & local images referenced by the portfolio and its
 * published blog posts, returning binary buffers for ZIP bundling or data URLs
 * for single-file HTML export.
 */
const collectPortfolioAssets = async (portfolio, blogPosts = []) => {
  const rawUrls = new Set();
  const addUrl = (u) => {
    const clean = String(u || '').trim();
    if (clean) rawUrls.add(clean);
  };

  addUrl(portfolio?.profile?.photoUrl);
  for (const proj of portfolio?.projects || []) {
    addUrl(proj?.coverUrl);
    for (const s of proj?.screenshots || []) addUrl(s);
    for (const g of proj?.gallery || []) addUrl(g?.url);
  }
  for (const post of blogPosts) {
    addUrl(post?.coverUrl);
    for (const g of post?.gallery || []) addUrl(g?.url);
    const content = String(post?.content || '');
    for (const match of content.matchAll(/!\[[^\]]*\]\(([^)\s"]+)/g)) {
      addUrl(match[1]);
    }
    for (const match of content.matchAll(/\/api\/uploads\/[a-f0-9]{24}/gi)) {
      addUrl(match[0]);
    }
  }

  const uploadIds = new Set();
  for (const url of rawUrls) {
    for (const m of url.matchAll(UPLOAD_ID_RX)) {
      uploadIds.add(m[1].toLowerCase());
    }
  }

  const uploadDocs = uploadIds.size
    ? await Upload.find({ _id: { $in: [...uploadIds] } }).lean()
    : [];
  const uploadMap = new Map(uploadDocs.map((doc) => [String(doc._id).toLowerCase(), doc]));

  const files = []; // { zipPath, buffer, mimeType, originalKey }
  const urlToRelFromRoot = new Map();
  const urlToDataUri = new Map();

  for (const [id, doc] of uploadMap.entries()) {
    if (!doc?.data) continue;
    const buf = Buffer.isBuffer(doc.data)
      ? doc.data
      : doc.data?.buffer
        ? Buffer.from(doc.data.buffer)
        : Buffer.from(doc.data);
    const ext = extFromMime(doc.mimeType);
    const filename = `upload-${id.slice(-8)}.${ext}`;
    const zipRel = `images/${filename}`;
    files.push({ name: zipRel, data: buf, store: true, mimeType: doc.mimeType || 'image/jpeg' });
    const dataUri = `data:${doc.mimeType || 'image/jpeg'};base64,${buf.toString('base64')}`;
    urlToRelFromRoot.set(id, `./${zipRel}`);
    urlToDataUri.set(id, dataUri);
  }

  // Also bundle local /images/... assets from client/public/images if referenced
  for (const url of rawUrls) {
    const localMatch = url.match(LOCAL_IMAGE_RX);
    if (localMatch) {
      const fname = localMatch[1];
      const diskPath = path.join(CLIENT_PUBLIC_DIR, 'images', fname);
      if (fs.existsSync(diskPath)) {
        const buf = fs.readFileSync(diskPath);
        const ext = path.extname(fname).slice(1).toLowerCase();
        const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'svg' ? 'image/svg+xml' : 'image/jpeg';
        const zipRel = `images/${fname}`;
        if (!files.some((f) => f.name === zipRel)) {
          files.push({ name: zipRel, data: buf, store: true, mimeType: mime });
        }
        urlToRelFromRoot.set(url, `./${zipRel}`);
        urlToDataUri.set(url, `data:${mime};base64,${buf.toString('base64')}`);
      }
    }
  }

  const resolveImg = (rawUrl, { inlineDataUri = false, subDir = false } = {}) => {
    const str = String(rawUrl || '').trim();
    if (!str) return '';
    const uploadMatch = str.match(/\/api\/uploads\/([a-f0-9]{24})/i);
    if (uploadMatch) {
      const id = uploadMatch[1].toLowerCase();
      if (inlineDataUri && urlToDataUri.has(id)) return urlToDataUri.get(id);
      if (urlToRelFromRoot.has(id)) {
        const rel = urlToRelFromRoot.get(id);
        return subDir ? `.${rel}` : rel; // ./images/... -> ../images/...
      }
    }
    if (inlineDataUri && urlToDataUri.has(str)) return urlToDataUri.get(str);
    if (urlToRelFromRoot.has(str)) {
      const rel = urlToRelFromRoot.get(str);
      return subDir ? `.${rel}` : rel;
    }
    if (/^https?:\/\//i.test(str) || str.startsWith('data:image/')) return str;
    return '';
  };

  return { files, resolveImg };
};

/* ------------------------------------------------------------------ */
/* Safe Static Markdown -> HTML Renderer for Exported Blog Articles    */
/* ------------------------------------------------------------------ */
const renderInlineMarkdown = (text = '') => {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, href) => {
    const clean = safeHref(href);
    return clean ? `<a href="${escapeHtml(clean)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
  });
  return out;
};

const renderBlogMarkdownToHtml = (markdown = '', resolveImg, opts = {}) => {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let inCode = false;
  let codeLang = '';
  let codeLines = [];
  let listItems = [];

  const flushList = () => {
    if (listItems.length) {
      blocks.push(`<ul>${listItems.map((li) => `<li>${renderInlineMarkdown(li)}</li>`).join('')}</ul>`);
      listItems = [];
    }
  };

  for (const line of lines) {
    const fence = line.match(/^```\s*([a-zA-Z0-9_-]*)/);
    if (fence) {
      flushList();
      if (!inCode) {
        inCode = true;
        codeLang = (fence[1] || '').toLowerCase();
        codeLines = [];
      } else {
        if (codeLang === 'gallery') {
          const items = codeLines
            .map((row) => row.split('|').map((s) => s.trim()))
            .filter((parts) => parts[0]);
          if (items.length) {
            blocks.push(
              `<div class="gallery-grid">${items
                .map(([u, alt = '', cap = '']) => {
                  const src = resolveImg(u, opts);
                  if (!src) return '';
                  return `<figure class="gallery-item"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" data-lightbox="${escapeHtml(src)}" data-caption="${escapeHtml(cap || alt)}" loading="lazy" />${cap ? `<figcaption>${escapeHtml(cap)}</figcaption>` : ''}</figure>`;
                })
                .join('')}</div>`
            );
          }
        } else {
          blocks.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        }
        inCode = false;
        codeLang = '';
        codeLines = [];
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s"]+)(?:\s+"([^"]*)")?\)$/);
    if (imgMatch) {
      flushList();
      const src = resolveImg(imgMatch[2], opts);
      if (src) {
        const alt = imgMatch[1] || '';
        const cap = imgMatch[3] || '';
        blocks.push(
          `<figure class="article-figure"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" data-lightbox="${escapeHtml(src)}" data-caption="${escapeHtml(cap || alt)}" loading="lazy" />${cap ? `<figcaption>${escapeHtml(cap)}</figcaption>` : ''}</figure>`
        );
      }
      continue;
    }

    if (trimmed.startsWith('### ')) {
      flushList();
      blocks.push(`<h3>${renderInlineMarkdown(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('## ')) {
      flushList();
      blocks.push(`<h2>${renderInlineMarkdown(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith('# ')) {
      flushList();
      blocks.push(`<h1>${renderInlineMarkdown(trimmed.slice(2))}</h1>`);
    } else if (trimmed.startsWith('> ')) {
      flushList();
      blocks.push(`<blockquote>${renderInlineMarkdown(trimmed.slice(2))}</blockquote>`);
    } else if (/^[-*]\s+/.test(trimmed)) {
      listItems.push(trimmed.replace(/^[-*]\s+/, ''));
    } else {
      flushList();
      blocks.push(`<p>${renderInlineMarkdown(trimmed)}</p>`);
    }
  }
  flushList();
  return blocks.join('\n');
};

/* ------------------------------------------------------------------ */
/* Standalone CSS + Interactive Lightbox / Nav JS                      */
/* ------------------------------------------------------------------ */
const buildStylesheet = (visuals) => {
  const { tokens, accent, fontStack, density } = visuals;
  const sectionPad = density === 'compact' ? '44px' : density === 'spacious' ? '84px' : '64px';
  const borderRule = `${tokens.borderWidth || '1px'} solid var(--line)`;

  return `/* Generated by PortiAI Static Website Exporter — Template: ${visuals.name} (${visuals.id}) */
:root {
  --bg: ${tokens.bg};
  --surface: ${tokens.surface};
  --surface-accent: ${tokens.surfaceAccent};
  --ink: ${tokens.ink};
  --muted: ${tokens.muted};
  --line: ${tokens.line};
  --accent: ${accent};
  --accent-ink: ${tokens.accentInk || '#ffffff'};
  --radius: ${tokens.radius || '12px'};
  --shadow: ${tokens.shadow || 'none'};
  --font: ${fontStack};
  --section-pad: ${sectionPad};
}

*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  min-height: 100vh;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font);
  line-height: 1.65;
  -webkit-font-smoothing: antialiased;
}
a { color: inherit; text-decoration: none; }
img { max-width: 100%; display: block; }

.container {
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: 0 24px;
}

/* Sticky Top Navigation */
.site-header {
  position: sticky;
  top: 0;
  z-index: 40;
  backdrop-filter: blur(12px);
  background: color-mix(in srgb, var(--surface) 86%, transparent);
  border-bottom: ${borderRule};
}
.nav-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 64px;
  gap: 16px;
}
.brand {
  font-weight: 700;
  font-size: 1.05rem;
  letter-spacing: -0.02em;
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.brand-dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: var(--accent);
}
.nav-links {
  display: flex;
  align-items: center;
  gap: 22px;
  flex-wrap: wrap;
}
.nav-links a {
  font-size: 0.9rem;
  color: var(--muted);
  font-weight: 500;
  transition: color 0.15s ease;
}
.nav-links a:hover, .nav-links a.active { color: var(--ink); }
.menu-toggle {
  display: none;
  background: var(--surface);
  color: var(--ink);
  border: ${borderRule};
  border-radius: 8px;
  padding: 7px 12px;
  font-size: 0.85rem;
  cursor: pointer;
}

/* Hero */
.hero {
  padding: calc(var(--section-pad) * 1.15) 0 var(--section-pad);
  border-bottom: ${borderRule};
}
.hero-grid {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 40px;
  align-items: center;
}
.eyebrow {
  display: inline-block;
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: var(--accent);
  margin-bottom: 12px;
}
.hero h1 {
  margin: 0;
  font-size: clamp(2.2rem, 5vw, 3.6rem);
  line-height: 1.08;
  letter-spacing: -0.035em;
}
.hero-role {
  margin: 12px 0 0;
  font-size: clamp(1.1rem, 2.2vw, 1.35rem);
  color: var(--muted);
  font-weight: 500;
}
.hero-summary {
  margin: 18px 0 0;
  max-width: 660px;
  font-size: 1.02rem;
  color: var(--muted);
}
.hero-actions {
  margin-top: 26px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 11px 20px;
  border-radius: var(--radius);
  font-weight: 600;
  font-size: 0.92rem;
  border: ${borderRule};
  transition: transform 0.15s ease, opacity 0.15s ease;
  cursor: pointer;
}
.btn:hover { transform: translateY(-1px); }
.btn-primary {
  background: var(--accent);
  color: #ffffff;
  border-color: var(--accent);
}
.btn-secondary {
  background: var(--surface);
  color: var(--ink);
}
.avatar-wrap {
  width: 168px;
  height: 168px;
  border-radius: calc(var(--radius) + 8px);
  overflow: hidden;
  border: ${borderRule};
  box-shadow: var(--shadow);
  background: var(--surface);
  flex-shrink: 0;
}
.avatar-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* Split layout support */
body.layout-split .main-split {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 44px;
  align-items: start;
}
body.layout-split .sticky-rail {
  position: sticky;
  top: 88px;
}

/* Sections */
.section {
  padding: var(--section-pad) 0;
  border-bottom: ${borderRule};
}
.section:last-of-type { border-bottom: none; }
.section-header { margin-bottom: 28px; }
.section-title {
  margin: 4px 0 0;
  font-size: clamp(1.5rem, 3vw, 2rem);
  letter-spacing: -0.025em;
}
.card {
  background: var(--surface);
  border: ${borderRule};
  border-radius: var(--radius);
  padding: 24px;
  box-shadow: var(--shadow);
}
.prose p { margin: 0 0 14px; color: var(--ink); }
.prose p:last-child { margin-bottom: 0; }

/* Skills */
.skills-groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 20px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.chip {
  display: inline-flex;
  align-items: center;
  padding: 6px 13px;
  border-radius: 999px;
  font-size: 0.84rem;
  font-weight: 500;
  background: var(--surface-accent);
  border: ${borderRule};
  color: var(--ink);
}

/* Projects */
.projects-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 24px;
}
body.layout-stack .projects-grid {
  grid-template-columns: 1fr;
}
.project-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
}
.project-cover {
  aspect-ratio: 16 / 10;
  background: var(--surface-accent);
  border-bottom: ${borderRule};
  overflow: hidden;
  cursor: zoom-in;
}
.project-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.25s ease;
}
.project-cover:hover img { transform: scale(1.02); }
.project-body {
  padding: 22px 24px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1;
}
.project-title {
  margin: 0;
  font-size: 1.22rem;
  letter-spacing: -0.015em;
}
.project-desc {
  margin: 0;
  color: var(--muted);
  font-size: 0.94rem;
}
.project-thumbs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 4px;
}
.project-thumbs img {
  width: 58px;
  height: 42px;
  object-fit: cover;
  border-radius: 6px;
  border: ${borderRule};
  cursor: zoom-in;
}
.project-links {
  margin-top: auto;
  padding-top: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 0.88rem;
  font-weight: 600;
}
.project-links a { color: var(--accent); }
.project-links a:hover { text-decoration: underline; }

/* Timeline / Experience / Education */
.timeline {
  display: grid;
  gap: 18px;
}
.timeline-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
}
.timeline-role {
  margin: 0;
  font-size: 1.1rem;
}
.timeline-meta {
  font-size: 0.86rem;
  color: var(--muted);
}

/* Blog & Galleries */
.gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
  margin: 20px 0;
}
.gallery-item, .article-figure {
  margin: 0;
  background: var(--surface);
  border: ${borderRule};
  border-radius: var(--radius);
  overflow: hidden;
}
.gallery-item img, .article-figure img {
  width: 100%;
  object-fit: cover;
  cursor: zoom-in;
}
.gallery-item figcaption, .article-figure figcaption {
  padding: 8px 12px;
  font-size: 0.82rem;
  color: var(--muted);
}

/* Contact & Footer */
.contact-links {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 18px;
}
.site-footer {
  padding: 36px 0;
  border-top: ${borderRule};
  font-size: 0.86rem;
  color: var(--muted);
  text-align: center;
}

/* Fullscreen Lightbox */
.lightbox {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(8, 9, 15, 0.92);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.lightbox.open { display: flex; }
.lightbox-inner {
  max-width: 1000px;
  max-height: 90vh;
  text-align: center;
}
.lightbox-inner img {
  max-height: 80vh;
  margin: 0 auto;
  border-radius: 10px;
}
.lightbox-caption {
  margin-top: 12px;
  color: #e4e4e7;
  font-size: 0.92rem;
}
.lightbox-close {
  position: fixed;
  top: 20px;
  right: 24px;
  background: rgba(255,255,255,0.12);
  color: #fff;
  border: 1px solid rgba(255,255,255,0.2);
  border-radius: 999px;
  padding: 8px 14px;
  cursor: pointer;
  font-size: 0.9rem;
}

@media (max-width: 820px) {
  .hero-grid { grid-template-columns: 1fr; }
  .avatar-wrap { width: 124px; height: 124px; order: -1; }
  body.layout-split .main-split { grid-template-columns: 1fr; }
  body.layout-split .sticky-rail { position: static; }
  .menu-toggle { display: inline-flex; }
  .nav-links {
    display: none;
    width: 100%;
    padding: 12px 0 16px;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }
  .nav-links.open { display: flex; }
  .nav-inner { flex-wrap: wrap; }
}
`;
};

const INTERACTIVE_JS = `/* PortiAI Static Portfolio Runtime — Mobile Nav & Image Lightbox */
(function () {
  var toggle = document.getElementById('menu-toggle');
  var nav = document.getElementById('nav-links');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var expanded = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    });
    nav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        nav.classList.remove('open');
      });
    });
  }

  var lb = document.getElementById('portiai-lightbox');
  var lbImg = document.getElementById('portiai-lightbox-img');
  var lbCap = document.getElementById('portiai-lightbox-cap');
  var lbClose = document.getElementById('portiai-lightbox-close');

  function closeLightbox() {
    if (!lb) return;
    lb.classList.remove('open');
    if (lbImg) lbImg.src = '';
  }

  document.querySelectorAll('[data-lightbox]').forEach(function (el) {
    el.addEventListener('click', function () {
      var src = el.getAttribute('data-lightbox');
      var cap = el.getAttribute('data-caption') || '';
      if (!lb || !lbImg || !src) return;
      lbImg.src = src;
      if (lbCap) lbCap.textContent = cap;
      lb.classList.add('open');
    });
  });

  if (lbClose) lbClose.addEventListener('click', closeLightbox);
  if (lb) {
    lb.addEventListener('click', function (e) {
      if (e.target === lb) closeLightbox();
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeLightbox();
  });
})();
`;

/* ------------------------------------------------------------------ */
/* Main Portfolio HTML Builder                                         */
/* ------------------------------------------------------------------ */
const buildPortfolioIndexHtml = ({
  portfolio,
  visuals,
  blogPosts = [],
  resolveImg,
  inlineCss = '',
  inlineJs = '',
  inlineDataUri = false,
}) => {
  const profile = portfolio?.profile || {};
  const fullName = profile.fullName || portfolio?.title || 'Portfolio';
  const roleTitle = profile.title || '';
  const summary = profile.summary || '';
  const bio = profile.bio || '';
  const location = profile.location || '';
  const email = profile.contactEmail || '';
  const photoSrc = resolveImg(profile.photoUrl, { inlineDataUri });

  const socials = portfolio?.socialLinks || {};
  const socialEntries = [
    socials.github && { label: 'GitHub', url: socials.github },
    socials.linkedin && { label: 'LinkedIn', url: socials.linkedin },
    socials.twitter && { label: 'X / Twitter', url: socials.twitter },
    socials.website && { label: 'Website', url: socials.website },
    ...(profile.links || []).filter((l) => l?.url).map((l) => ({ label: l.label || 'Link', url: l.url })),
  ].filter(Boolean);

  const orderedSections = [...(portfolio?.visibleSections || [])]
    .filter((s) => s.visible !== false)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const sectionIds = orderedSections.length
    ? orderedSections.map((s) => s.id)
    : ['about', 'skills', 'projects', 'experience', 'education', 'achievements', 'contact'];

  const renderSection = (secId) => {
    if (secId === 'about') {
      const text = bio || summary;
      if (!text) return '';
      const paragraphs = String(text)
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean);
      return `<section id="about" class="section">
        <div class="section-header">
          <span class="eyebrow">About</span>
          <h2 class="section-title">About Me</h2>
        </div>
        <div class="card prose">
          ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
        </div>
      </section>`;
    }

    if (secId === 'skills') {
      const skills = portfolio?.skills || [];
      if (!skills.length) return '';
      const tech = skills.filter((s) => s.category !== 'soft');
      const soft = skills.filter((s) => s.category === 'soft');
      return `<section id="skills" class="section">
        <div class="section-header">
          <span class="eyebrow">Capabilities</span>
          <h2 class="section-title">Skills &amp; Technologies</h2>
        </div>
        <div class="skills-groups">
          ${
            tech.length
              ? `<div class="card">
                  <strong>Technical Skills</strong>
                  <div class="chips">${tech.map((s) => `<span class="chip">${escapeHtml(s.name)}</span>`).join('')}</div>
                </div>`
              : ''
          }
          ${
            soft.length
              ? `<div class="card">
                  <strong>Collaboration &amp; Strengths</strong>
                  <div class="chips">${soft.map((s) => `<span class="chip">${escapeHtml(s.name)}</span>`).join('')}</div>
                </div>`
              : ''
          }
        </div>
      </section>`;
    }

    if (secId === 'projects') {
      const projects = portfolio?.projects || [];
      if (!projects.length) return '';
      return `<section id="projects" class="section">
        <div class="section-header">
          <span class="eyebrow">Selected Work</span>
          <h2 class="section-title">Featured Projects</h2>
        </div>
        <div class="projects-grid">
          ${projects
            .map((proj) => {
              const galleryItems =
                Array.isArray(proj.gallery) && proj.gallery.length
                  ? proj.gallery
                  : (proj.screenshots || []).map((u) => ({ url: u, alt: proj.name || '', caption: '' }));
              const primaryRaw = proj.coverUrl || galleryItems[0]?.url || '';
              const coverSrc = resolveImg(primaryRaw, { inlineDataUri });
              const extraGallery = galleryItems
                .map((g) => ({
                  src: resolveImg(g?.url, { inlineDataUri }),
                  alt: g?.alt || proj.name || 'Project screenshot',
                  caption: g?.caption || '',
                }))
                .filter((g) => g.src);

              const liveHref = safeHref(proj.projectUrl);
              const repoHref = safeHref(proj.githubUrl);

              return `<article class="card project-card">
                ${
                  coverSrc
                    ? `<div class="project-cover" data-lightbox="${escapeHtml(coverSrc)}" data-caption="${escapeHtml(proj.name || '')}">
                        <img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(proj.name || 'Project cover')}" loading="lazy" />
                      </div>`
                    : ''
                }
                <div class="project-body">
                  <h3 class="project-title">${escapeHtml(proj.name || 'Untitled Project')}</h3>
                  ${
                    proj.shortDescription
                      ? `<p class="project-desc"><strong>${escapeHtml(proj.shortDescription)}</strong></p>`
                      : ''
                  }
                  ${proj.description ? `<p class="project-desc">${escapeHtml(proj.description)}</p>` : ''}
                  ${
                    proj.technologies?.length
                      ? `<div class="chips">${proj.technologies.map((t) => `<span class="chip">${escapeHtml(t)}</span>`).join('')}</div>`
                      : ''
                  }
                  ${
                    extraGallery.length > 1
                      ? `<div class="project-thumbs">
                          ${extraGallery
                            .map(
                              (img) =>
                                `<img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt)}" data-lightbox="${escapeHtml(img.src)}" data-caption="${escapeHtml(img.caption || img.alt)}" loading="lazy" />`
                            )
                            .join('')}
                        </div>`
                      : ''
                  }
                  ${
                    liveHref || repoHref
                      ? `<div class="project-links">
                          ${liveHref ? `<a href="${escapeHtml(liveHref)}" target="_blank" rel="noopener noreferrer">Live Demo ↗</a>` : ''}
                          ${repoHref ? `<a href="${escapeHtml(repoHref)}" target="_blank" rel="noopener noreferrer">Source Code ↗</a>` : ''}
                        </div>`
                      : ''
                  }
                </div>
              </article>`;
            })
            .join('\n')}
        </div>
      </section>`;
    }

    if (secId === 'experience') {
      const items = portfolio?.experience || [];
      if (!items.length) return '';
      return `<section id="experience" class="section">
        <div class="section-header">
          <span class="eyebrow">Career</span>
          <h2 class="section-title">Experience</h2>
        </div>
        <div class="timeline">
          ${items
            .map(
              (exp) => `<div class="card">
                <div class="timeline-head">
                  <h3 class="timeline-role">${escapeHtml(exp.role || 'Role')}${exp.organization ? ` · ${escapeHtml(exp.organization)}` : ''}</h3>
                  <span class="timeline-meta">${escapeHtml([exp.startDate, exp.endDate || (exp.current ? 'Present' : '')].filter(Boolean).join(' — '))}</span>
                </div>
                ${exp.location ? `<div class="timeline-meta" style="margin-top:4px;">${escapeHtml(exp.location)}</div>` : ''}
                ${exp.responsibilities ? `<p style="margin:12px 0 0;color:var(--muted);">${escapeHtml(exp.responsibilities)}</p>` : ''}
              </div>`
            )
            .join('\n')}
        </div>
      </section>`;
    }

    if (secId === 'education') {
      const items = portfolio?.education || [];
      if (!items.length) return '';
      return `<section id="education" class="section">
        <div class="section-header">
          <span class="eyebrow">Academic Background</span>
          <h2 class="section-title">Education</h2>
        </div>
        <div class="timeline">
          ${items
            .map(
              (edu) => `<div class="card">
                <div class="timeline-head">
                  <h3 class="timeline-role">${escapeHtml([edu.degree, edu.field].filter(Boolean).join(' in ') || edu.institution || 'Education')}</h3>
                  <span class="timeline-meta">${escapeHtml([edu.startDate, edu.endDate].filter(Boolean).join(' — '))}</span>
                </div>
                ${edu.institution ? `<div class="timeline-meta" style="margin-top:4px;">${escapeHtml(edu.institution)}${edu.grade ? ` · ${escapeHtml(edu.grade)}` : ''}</div>` : ''}
                ${edu.achievements ? `<p style="margin:10px 0 0;color:var(--muted);">${escapeHtml(edu.achievements)}</p>` : ''}
              </div>`
            )
            .join('\n')}
        </div>
      </section>`;
    }

    if (secId === 'achievements') {
      const items = portfolio?.achievements || [];
      if (!items.length) return '';
      return `<section id="achievements" class="section">
        <div class="section-header">
          <span class="eyebrow">Recognition</span>
          <h2 class="section-title">Certifications &amp; Achievements</h2>
        </div>
        <div class="timeline">
          ${items
            .map(
              (ach) => `<div class="card">
                <div class="timeline-head">
                  <h3 class="timeline-role">${escapeHtml(ach.title || 'Achievement')}</h3>
                  <span class="timeline-meta">${escapeHtml([ach.issuer, ach.date].filter(Boolean).join(' · '))}</span>
                </div>
                ${ach.description ? `<p style="margin:8px 0 0;color:var(--muted);">${escapeHtml(ach.description)}</p>` : ''}
              </div>`
            )
            .join('\n')}
        </div>
      </section>`;
    }

    if (secId === 'contact') {
      if (!email && !socialEntries.length && !location) return '';
      return `<section id="contact" class="section">
        <div class="section-header">
          <span class="eyebrow">Get In Touch</span>
          <h2 class="section-title">Contact</h2>
        </div>
        <div class="card">
          <p style="margin:0;color:var(--muted);">
            ${location ? `Based in <strong>${escapeHtml(location)}</strong>. ` : ''}Feel free to reach out for opportunities, collaborations, or engineering inquiries.
          </p>
          <div class="contact-links">
            ${email ? `<a class="btn btn-primary" href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>` : ''}
            ${socialEntries
              .map((s) => {
                const href = safeHref(s.url);
                return href
                  ? `<a class="btn btn-secondary" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label)} ↗</a>`
                  : '';
              })
              .join('')}
          </div>
        </div>
      </section>`;
    }

    return '';
  };

  const renderedSections = sectionIds
    .map((id) => ({ id, html: renderSection(id) }))
    .filter((s) => s.html);

  const blogSectionHtml =
    portfolio?.blog?.enabled && blogPosts.length > 0
      ? `<section id="blog" class="section">
          <div class="section-header">
            <span class="eyebrow">Writing</span>
            <h2 class="section-title">${escapeHtml(portfolio.blog.title || 'Articles & Notes')}</h2>
            ${portfolio.blog.intro ? `<p style="margin:8px 0 0;color:var(--muted);">${escapeHtml(portfolio.blog.intro)}</p>` : ''}
          </div>
          <div class="projects-grid">
            ${blogPosts
              .map((post) => {
                const cover = resolveImg(post.coverUrl, { inlineDataUri });
                const postHref = inlineDataUri ? `#post-${post.slug}` : `./blog/${post.slug}.html`;
                return `<article class="card project-card">
                  ${cover ? `<div class="project-cover"><img src="${escapeHtml(cover)}" alt="${escapeHtml(post.title)}" loading="lazy" /></div>` : ''}
                  <div class="project-body">
                    <h3 class="project-title">${escapeHtml(post.title)}</h3>
                    ${post.excerpt ? `<p class="project-desc">${escapeHtml(post.excerpt)}</p>` : ''}
                    <div class="project-links"><a href="${escapeHtml(postHref)}">Read Article →</a></div>
                  </div>
                </article>`;
              })
              .join('\n')}
          </div>
        </section>`
      : '';

  const inlineBlogArticlesHtml =
    inlineDataUri && portfolio?.blog?.enabled && blogPosts.length > 0
      ? blogPosts
          .map(
            (post) => `<section id="post-${escapeHtml(post.slug)}" class="section">
              <div class="card prose">
                <span class="eyebrow">Article</span>
                <h2 class="section-title" style="margin-bottom:16px;">${escapeHtml(post.title)}</h2>
                ${renderBlogMarkdownToHtml(post.content, resolveImg, { inlineDataUri: true })}
              </div>
            </section>`
          )
          .join('\n')
      : '';

  const navItems = [
    ...renderedSections.map((s) => ({
      href: `#${s.id}`,
      label: s.id.charAt(0).toUpperCase() + s.id.slice(1),
    })),
    ...(blogSectionHtml ? [{ href: '#blog', label: 'Blog' }] : []),
  ];

  const bodySectionsHtml =
    visuals.layoutId === 'split'
      ? `<div class="container main-split">
          <aside class="sticky-rail" style="padding-top:44px;">
            <div class="card">
              ${photoSrc ? `<div class="avatar-wrap" style="width:100%;height:auto;aspect-ratio:1/1;margin-bottom:18px;"><img src="${escapeHtml(photoSrc)}" alt="${escapeHtml(fullName)}" /></div>` : ''}
              <h1 style="margin:0;font-size:1.75rem;line-height:1.15;">${escapeHtml(fullName)}</h1>
              ${roleTitle ? `<p style="margin:8px 0 0;color:var(--accent);font-weight:600;">${escapeHtml(roleTitle)}</p>` : ''}
              ${location ? `<p style="margin:6px 0 0;font-size:0.88rem;color:var(--muted);">${escapeHtml(location)}</p>` : ''}
              ${summary ? `<p style="margin:14px 0 0;font-size:0.92rem;color:var(--muted);">${escapeHtml(summary)}</p>` : ''}
              ${email ? `<div style="margin-top:18px;"><a class="btn btn-primary" style="width:100%;justify-content:center;" href="mailto:${escapeHtml(email)}">Contact Me</a></div>` : ''}
            </div>
          </aside>
          <div>
            ${renderedSections.map((s) => s.html).join('\n')}
            ${blogSectionHtml}
            ${inlineBlogArticlesHtml}
          </div>
        </div>`
      : `<section class="hero">
          <div class="container hero-grid">
            <div>
              ${location ? `<span class="eyebrow">${escapeHtml(location)}</span>` : ''}
              <h1>${escapeHtml(fullName)}</h1>
              ${roleTitle ? `<p class="hero-role">${escapeHtml(roleTitle)}</p>` : ''}
              ${summary || bio ? `<p class="hero-summary">${escapeHtml(summary || bio.slice(0, 260))}</p>` : ''}
              <div class="hero-actions">
                ${renderedSections.some((s) => s.id === 'projects') ? `<a class="btn btn-primary" href="#projects">View Projects</a>` : ''}
                ${email ? `<a class="btn btn-secondary" href="mailto:${escapeHtml(email)}">Get in Touch</a>` : ''}
              </div>
            </div>
            ${
              photoSrc
                ? `<div class="avatar-wrap">
                    <img src="${escapeHtml(photoSrc)}" alt="${escapeHtml(fullName)}" />
                  </div>`
                : ''
            }
          </div>
        </section>
        <main class="container">
          ${renderedSections.map((s) => s.html).join('\n')}
          ${blogSectionHtml}
          ${inlineBlogArticlesHtml}
        </main>`;

  const titleTag = `${fullName}${roleTitle ? ` — ${roleTitle}` : ''}`;
  const metaDesc = summary || bio.slice(0, 160) || `${fullName} portfolio website`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(titleTag)}</title>
  <meta name="description" content="${escapeHtml(metaDesc)}" />
  ${inlineCss ? `<style>\n${inlineCss}\n</style>` : '<link rel="stylesheet" href="./assets/styles.css" />'}
</head>
<body class="layout-${escapeHtml(visuals.layoutId)} style-${escapeHtml(visuals.styleId)}">
  <header class="site-header">
    <div class="container nav-inner">
      <a class="brand" href="#">
        <span class="brand-dot" aria-hidden="true"></span>
        <span>${escapeHtml(fullName)}</span>
      </a>
      <button id="menu-toggle" class="menu-toggle" type="button" aria-expanded="false" aria-controls="nav-links">Menu</button>
      <nav id="nav-links" class="nav-links" aria-label="Portfolio sections">
        ${navItems.map((item) => `<a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`).join('\n        ')}
      </nav>
    </div>
  </header>

  ${bodySectionsHtml}

  <footer class="site-footer">
    <div class="container">
      © ${new Date().getUTCFullYear()} ${escapeHtml(fullName)}. All rights reserved.
    </div>
  </footer>

  <div id="portiai-lightbox" class="lightbox" role="dialog" aria-modal="true" aria-label="Image preview">
    <button id="portiai-lightbox-close" class="lightbox-close" type="button">Close ✕</button>
    <div class="lightbox-inner">
      <img id="portiai-lightbox-img" src="" alt="Expanded view" />
      <div id="portiai-lightbox-cap" class="lightbox-caption"></div>
    </div>
  </div>

  ${inlineJs ? `<script>\n${inlineJs}\n</script>` : '<script src="./assets/main.js" defer></script>'}
</body>
</html>
`;
};

const buildBlogPostHtml = ({ post, portfolio, visuals, resolveImg }) => {
  const fullName = portfolio?.profile?.fullName || portfolio?.title || 'Portfolio';
  const cover = resolveImg(post.coverUrl, { subDir: true });
  const galleryItems = (post.gallery || [])
    .map((g) => ({
      src: resolveImg(g?.url, { subDir: true }),
      alt: g?.alt || post.title,
      caption: g?.caption || '',
    }))
    .filter((g) => g.src);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(post.title)} — ${escapeHtml(fullName)}</title>
  <link rel="stylesheet" href="../assets/styles.css" />
</head>
<body class="style-${escapeHtml(visuals.styleId)}">
  <header class="site-header">
    <div class="container nav-inner">
      <a class="brand" href="../index.html">← Back to ${escapeHtml(fullName)}</a>
    </div>
  </header>
  <main class="container section">
    <article class="card prose" style="max-width:820px;margin:0 auto;">
      <span class="eyebrow">Article</span>
      <h1 style="margin:6px 0 14px;font-size:clamp(1.8rem,4vw,2.6rem);line-height:1.15;">${escapeHtml(post.title)}</h1>
      ${post.excerpt ? `<p style="font-size:1.08rem;color:var(--muted);">${escapeHtml(post.excerpt)}</p>` : ''}
      ${cover ? `<figure class="article-figure" style="margin:22px 0;"><img src="${escapeHtml(cover)}" alt="${escapeHtml(post.title)}" data-lightbox="${escapeHtml(cover)}" /></figure>` : ''}
      ${renderBlogMarkdownToHtml(post.content, resolveImg, { subDir: true })}
      ${
        galleryItems.length
          ? `<div class="gallery-grid">${galleryItems
              .map(
                (img) =>
                  `<figure class="gallery-item"><img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt)}" data-lightbox="${escapeHtml(img.src)}" data-caption="${escapeHtml(img.caption || img.alt)}" />${img.caption ? `<figcaption>${escapeHtml(img.caption)}</figcaption>` : ''}</figure>`
              )
              .join('')}</div>`
          : ''
      }
    </article>
  </main>
  <div id="portiai-lightbox" class="lightbox" role="dialog" aria-modal="true">
    <button id="portiai-lightbox-close" class="lightbox-close" type="button">Close ✕</button>
    <div class="lightbox-inner">
      <img id="portiai-lightbox-img" src="" alt="Expanded view" />
      <div id="portiai-lightbox-cap" class="lightbox-caption"></div>
    </div>
  </div>
  <script src="../assets/main.js" defer></script>
</body>
</html>
`;
};

export const buildWebsiteExportBasename = (portfolio) => {
  const raw = portfolio?.slug || portfolio?.profile?.fullName || portfolio?.title || 'portfolio';
  return (
    String(raw)
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'portfolio'
  );
};

/**
 * Generates a complete, self-contained static website `.zip` Buffer for `portfolio`.
 */
export const generatePortfolioWebsiteZip = async (portfolio) => {
  const plain = typeof portfolio.toPublicJSON === 'function' ? portfolio.toOwnerJSON() : portfolio;
  const blogPosts = plain.blog?.enabled
    ? await BlogPost.find({ portfolioId: portfolio._id || plain.id, published: true })
        .sort({ publishedAt: -1 })
        .lean()
    : [];

  const visuals = resolveTemplateVisuals(plain);
  const { files: imageFiles, resolveImg } = await collectPortfolioAssets(plain, blogPosts);
  const css = buildStylesheet(visuals);
  const indexHtml = buildPortfolioIndexHtml({
    portfolio: plain,
    visuals,
    blogPosts,
    resolveImg,
  });

  const readmeTxt = `${plain.profile?.fullName || plain.title || 'Portfolio'} — Static Website Package
========================================================================
Template: ${visuals.name} (${visuals.id})
Exported from PortiAI

Included files:
- index.html          Main responsive portfolio website
- assets/styles.css   Template-matched responsive stylesheet
- assets/main.js      Mobile navigation & fullscreen image lightbox
- images/             Bundled profile photo, project screenshots & blog media
${blogPosts.length ? '- blog/               Published blog articles\n' : ''}
How to view locally:
1. Extract this ZIP archive into a folder first (do not open index.html from inside the unextracted ZIP preview).
2. Double-click index.html to open it in Chrome, Edge, Firefox, or Safari.

How to deploy online for free:
- Netlify Drop: Drag and drop the extracted folder onto https://app.netlify.com/drop
- GitHub Pages / Vercel / Cloudflare Pages: Upload the extracted files to any static repository.
`;

  const zipEntries = [
    { name: 'index.html', data: Buffer.from(indexHtml, 'utf8') },
    { name: 'assets/styles.css', data: Buffer.from(css, 'utf8') },
    { name: 'assets/main.js', data: Buffer.from(INTERACTIVE_JS, 'utf8') },
    { name: 'README.txt', data: Buffer.from(readmeTxt, 'utf8') },
    ...imageFiles,
  ];

  for (const post of blogPosts) {
    const postHtml = buildBlogPostHtml({ post, portfolio: plain, visuals, resolveImg });
    zipEntries.push({
      name: `blog/${post.slug}.html`,
      data: Buffer.from(postHtml, 'utf8'),
    });
  }

  const buffer = createZipBuffer(zipEntries);
  const filename = `${buildWebsiteExportBasename(plain)}-website.zip`;
  return { buffer, filename };
};

/**
 * Generates a single self-contained `.html` file with inline CSS, JS, and data-URI images.
 */
export const generatePortfolioSingleHtml = async (portfolio) => {
  const plain = typeof portfolio.toOwnerJSON === 'function' ? portfolio.toOwnerJSON() : portfolio;
  const blogPosts = plain.blog?.enabled
    ? await BlogPost.find({ portfolioId: portfolio._id || plain.id, published: true })
        .sort({ publishedAt: -1 })
        .lean()
    : [];

  const visuals = resolveTemplateVisuals(plain);
  const { resolveImg } = await collectPortfolioAssets(plain, blogPosts);
  const css = buildStylesheet(visuals);
  const html = buildPortfolioIndexHtml({
    portfolio: plain,
    visuals,
    blogPosts,
    resolveImg,
    inlineCss: css,
    inlineJs: INTERACTIVE_JS,
    inlineDataUri: true,
  });

  const buffer = Buffer.from(html, 'utf8');
  const filename = `${buildWebsiteExportBasename(plain)}-portfolio.html`;
  return { buffer, filename };
};
