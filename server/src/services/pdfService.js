import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { Upload } from '../models/Upload.js';
import { SECTION_DEFINITIONS } from '../utils/portfolioDefaults.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cataloguePath = path.join(__dirname, '../data/templateCatalogue.json');
const catalogueData = JSON.parse(fs.readFileSync(cataloguePath, 'utf8'));
const TEMPLATE_MAP = new Map((catalogueData.templates || []).map((t) => [t.id, t]));

const STYLE_PALETTES = {
  paper: {
    dark: false,
    pageBg: '#ffffff',
    cardBg: '#f8fafc',
    headerBg: null, // uses tinted accent
    ink: '#0f172a',
    body: '#334155',
    muted: '#64748b',
    line: '#e2e8f0',
  },
  noir: {
    dark: true,
    pageBg: '#0c0d10',
    cardBg: '#15171d',
    headerBg: '#12141a',
    ink: '#f4f4f6',
    body: '#d4d4d8',
    muted: '#a1a1aa',
    line: '#27272f',
  },
  glass: {
    dark: false,
    pageBg: '#f6f8ff',
    cardBg: '#ffffff',
    headerBg: '#eef2ff',
    ink: '#121826',
    body: '#334155',
    muted: '#526077',
    line: '#dbe3f8',
  },
  obsidian: {
    dark: true,
    pageBg: '#0b0b16',
    cardBg: '#141426',
    headerBg: '#161332',
    ink: '#f5f3ff',
    body: '#ddd6fe',
    muted: '#a9a2c8',
    line: '#292548',
  },
  neumorph: {
    dark: false,
    pageBg: '#f1f5f9',
    cardBg: '#ffffff',
    headerBg: '#e6ecf4',
    ink: '#1e293b',
    body: '#334155',
    muted: '#5f6b7c',
    line: '#cbd5e1',
  },
  brutal: {
    dark: false,
    pageBg: '#faf7ef',
    cardBg: '#fffdf7',
    headerBg: '#f3ebd8',
    ink: '#111111',
    body: '#262626',
    muted: '#525252',
    line: '#111111',
    brutalBorder: true,
  },
  cinematic: {
    dark: true,
    pageBg: '#0b0c0e',
    cardBg: '#141619',
    headerBg: '#15171b',
    ink: '#f5f0e6',
    body: '#ded8cc',
    muted: '#a8a196',
    line: '#2b2d31',
  },
  editorial: {
    dark: false,
    pageBg: '#faf7f1',
    cardBg: '#fffdf9',
    headerBg: '#f2ece0',
    ink: '#1b1714',
    body: '#38312b',
    muted: '#6a6157',
    line: '#dfd6c5',
  },
  neon: {
    dark: true,
    pageBg: '#070a18',
    cardBg: '#10162f',
    headerBg: '#0e1636',
    ink: '#eef4ff',
    body: '#d4e0fb',
    muted: '#9fb0da',
    line: '#233463',
  },
  monochrome: {
    dark: false,
    pageBg: '#ffffff',
    cardBg: '#f5f5f4',
    headerBg: '#f4f4f3',
    ink: '#0a0a0a',
    body: '#262626',
    muted: '#575757',
    line: '#d4d4d4',
  },
};

const FONT_FAMILIES = {
  sans: {
    regular: 'Helvetica',
    bold: 'Helvetica-Bold',
    italic: 'Helvetica-Oblique',
  },
  serif: {
    regular: 'Times-Roman',
    bold: 'Times-Bold',
    italic: 'Times-Italic',
  },
  mono: {
    regular: 'Courier',
    bold: 'Courier-Bold',
    italic: 'Courier-Oblique',
  },
};

const normalizeHex = (hex, fallback = '#6d28d9') =>
  typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim()) ? hex.trim() : fallback;

const hexToRgb = (hex) => {
  const clean = normalizeHex(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
};

const tintHex = (hex, ratio = 0.9) => {
  const { r, g, b } = hexToRgb(hex);
  const mix = (channel) => Math.round(channel + (255 - channel) * ratio);
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
};

const lightenHex = (hex, ratio = 0.35) => {
  const { r, g, b } = hexToRgb(hex);
  const mix = (channel) => Math.round(channel + (255 - channel) * ratio);
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
};

const darkenHex = (hex, ratio = 0.3) => {
  const { r, g, b } = hexToRgb(hex);
  const mix = (channel) => Math.round(channel * (1 - ratio));
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
};

export const buildPortfolioPdfFilename = (portfolio) => {
  const rawName = portfolio?.profile?.fullName || portfolio?.title || 'Portfolio';
  const cleaned = String(rawName)
    .replace(/[^a-zA-Z0-9\s_-]+/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 48);
  return `${cleaned || 'PortiAI'}_Portfolio.pdf`;
};

const extractUploadId = (url) => {
  if (!url || typeof url !== 'string') return null;
  const match = /\/api\/uploads\/([a-f0-9]{24})/i.exec(url);
  return match ? match[1] : null;
};

/**
 * Loads PNG/JPEG image bytes stored in MongoDB `Upload` or inline base64 data URIs
 * so PDFKit can embed profile portraits and project screenshots directly.
 */
const resolveEmbeddableImageBuffer = async (url) => {
  if (!url || typeof url !== 'string') return null;

  const dataMatch = /^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=\s]+)$/i.exec(url.trim());
  if (dataMatch) {
    try {
      return Buffer.from(dataMatch[2].replace(/\s+/g, ''), 'base64');
    } catch {
      return null;
    }
  }

  const uploadId = extractUploadId(url);
  if (!uploadId) return null;
  try {
    const upload = await Upload.findById(uploadId).select('+data');
    if (!upload || !upload.data) return null;
    if (!['image/png', 'image/jpeg'].includes(upload.mimeType)) return null;
    return Buffer.isBuffer(upload.data) ? upload.data : Buffer.from(upload.data);
  } catch {
    return null;
  }
};

const collectProjectImageUrls = (project) => {
  const seen = new Set();
  const urls = [];
  const push = (u) => {
    if (typeof u === 'string' && u.trim() && !seen.has(u.trim())) {
      seen.add(u.trim());
      urls.push(u.trim());
    }
  };
  push(project?.coverUrl);
  for (const g of project?.gallery || []) push(g?.url);
  for (const s of project?.screenshots || []) push(s);
  return urls;
};

const cleanUrlDisplay = (url) => {
  if (!url) return '';
  return String(url).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
};

/**
 * Generates a real, multi-page A4 vector PDF buffer with selectable text,
 * clickable links, embedded portraits/screenshots, and template-aligned styling.
 */
export const generatePortfolioPdfBuffer = async (portfolio, { publicOrigin = '' } = {}) => {
  const templateMeta = TEMPLATE_MAP.get(portfolio.templateId) || {
    id: 'developer',
    name: 'Minimal Developer',
    accent: '#2563eb',
    font: 'sans',
    style: 'paper',
  };

  const styleKey = STYLE_PALETTES[templateMeta.style] ? templateMeta.style : 'paper';
  const palette = STYLE_PALETTES[styleKey];
  const isDark = Boolean(palette.dark);

  const accent = normalizeHex(portfolio.theme?.accent || templateMeta.accent || '#7c3aed');
  const accentText = isDark ? lightenHex(accent, 0.32) : darkenHex(accent, 0.22);
  const accentTint = tintHex(accent, 0.91);
  const fontKey = FONT_FAMILIES[portfolio.theme?.font]
    ? portfolio.theme.font
    : templateMeta.style === 'editorial'
      ? 'serif'
      : templateMeta.font || 'sans';
  const fonts = FONT_FAMILIES[fontKey] || FONT_FAMILIES.sans;
  const compact = portfolio.theme?.density === 'compact';

  const profile = portfolio.profile || {};
  const fullName = profile.fullName?.trim() || portfolio.title?.trim() || 'Portfolio';
  const roleTitle = profile.title?.trim() || '';
  const location = profile.location?.trim() || '';
  const contactEmail = profile.contactEmail?.trim() || '';
  const summary = profile.summary?.trim() || '';
  const bio = profile.bio?.trim() || '';

  const publicUrl =
    portfolio.published && portfolio.slug && publicOrigin
      ? `${publicOrigin.replace(/\/$/, '')}/p/${portfolio.slug}`
      : '';

  const photoBuffer = await resolveEmbeddableImageBuffer(profile.photoUrl);

  const projectScreenshotBuffers = new Map();
  for (let i = 0; i < (portfolio.projects || []).length; i += 1) {
    const candidateUrls = collectProjectImageUrls(portfolio.projects[i]).slice(0, 2);
    const buffers = [];
    for (const candidate of candidateUrls) {
      const buf = await resolveEmbeddableImageBuffer(candidate);
      if (buf) buffers.push(buf);
    }
    if (buffers.length) projectScreenshotBuffers.set(i, buffers);
  }

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 46, bottom: 52, left: 46, right: 46 },
      bufferPages: true,
      info: {
        Title: `${fullName}${roleTitle ? ` — ${roleTitle}` : ''}`,
        Author: fullName,
        Subject: `Professional Portfolio — ${templateMeta.name || 'PortiAI'}`,
        Creator: 'PortiAI Portfolio Platform',
        Producer: 'PortiAI PDF Engine',
      },
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const marginLeft = doc.page.margins.left;
    const marginRight = doc.page.margins.right;
    const contentWidth = pageWidth - marginLeft - marginRight;
    const bottomLimit = () => pageHeight - doc.page.margins.bottom - 14;

    const paintPageCanvas = (withTopBar = false) => {
      doc.save();
      doc.rect(0, 0, pageWidth, pageHeight).fill(palette.pageBg);
      if (withTopBar) {
        doc.rect(0, 0, pageWidth, 4.5).fill(accent);
      }
      doc.restore();
    };

    // Paint page 1 background aligned with the selected template style
    paintPageCanvas(false);

    const ensureSpace = (needed = 64) => {
      if (doc.y + needed > bottomLimit()) {
        doc.addPage();
        paintPageCanvas(true);
        doc.y = doc.page.margins.top;
      }
    };

    /* ---------------------------------------------------------------- */
    /* Header Band (aligned with selected template style & accent)      */
    /* ---------------------------------------------------------------- */
    const headerBg = palette.headerBg || accentTint;
    const headerPrimary = palette.ink;
    const headerMuted = palette.muted;
    const headerLinkColor = accentText;

    const avatarSize = 64;
    const textStartX = marginLeft + avatarSize + 18;
    const headerTextWidth = contentWidth - avatarSize - 18;

    doc.font(fonts.bold).fontSize(22);
    const nameHeight = doc.heightOfString(fullName, { width: headerTextWidth });
    doc.font(fonts.regular).fontSize(11.5);
    const titleHeight = roleTitle ? doc.heightOfString(roleTitle, { width: headerTextWidth }) + 4 : 0;
    const social = portfolio.socialLinks || {};

    const headerLinks = [];
    if (social.github) headerLinks.push({ label: `GitHub: ${cleanUrlDisplay(social.github)}`, url: social.github });
    if (social.linkedin) headerLinks.push({ label: `LinkedIn: ${cleanUrlDisplay(social.linkedin)}`, url: social.linkedin });
    if (social.website) headerLinks.push({ label: cleanUrlDisplay(social.website), url: social.website });
    if (social.twitter) headerLinks.push({ label: `X: ${cleanUrlDisplay(social.twitter)}`, url: social.twitter });
    (profile.links || []).forEach((lnk) => {
      if (lnk?.url) {
        headerLinks.push({ label: lnk.label || cleanUrlDisplay(lnk.url), url: lnk.url });
      }
    });
    if (publicUrl) {
      headerLinks.push({ label: `Portfolio: ${cleanUrlDisplay(publicUrl)}`, url: publicUrl });
    }

    const extraLinkHeight = headerLinks.length ? 26 : 0;
    const headerHeight = Math.max(128, 48 + nameHeight + titleHeight + 24 + extraLinkHeight);

    doc.save();
    doc.rect(0, 0, pageWidth, headerHeight).fill(headerBg);
    doc.rect(0, 0, pageWidth, 5).fill(accent);
    doc
      .moveTo(0, headerHeight)
      .lineTo(pageWidth, headerHeight)
      .lineWidth(palette.brutalBorder ? 1.5 : 0.7)
      .strokeColor(palette.line)
      .stroke();
    doc.restore();

    const headerTopY = 26;

    // Profile Photo or Crisp Vector Initials Monogram
    const avatarCenterX = marginLeft + avatarSize / 2;
    const avatarCenterY = headerTopY + avatarSize / 2 + 4;
    const drawMonogram = () => {
      const initials = fullName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('');
      doc.save();
      doc.circle(avatarCenterX, avatarCenterY, avatarSize / 2).fill(accent);
      doc.fillColor('#ffffff').font(fonts.bold).fontSize(20);
      doc.text(initials || 'P', marginLeft, avatarCenterY - 8, {
        width: avatarSize,
        align: 'center',
      });
      doc.restore();
    };

    if (photoBuffer) {
      try {
        doc.save();
        doc.circle(avatarCenterX, avatarCenterY, avatarSize / 2).clip();
        doc.image(photoBuffer, marginLeft, headerTopY + 4, {
          cover: [avatarSize, avatarSize],
          align: 'center',
          valign: 'center',
        });
        doc.restore();
        doc.save();
        doc.circle(avatarCenterX, avatarCenterY, avatarSize / 2).lineWidth(1.6).stroke(accent);
        doc.restore();
      } catch {
        drawMonogram();
      }
    } else {
      drawMonogram();
    }

    doc.y = headerTopY;
    doc
      .fillColor(headerPrimary)
      .font(fonts.bold)
      .fontSize(22)
      .text(fullName, textStartX, doc.y, { width: headerTextWidth });

    if (roleTitle) {
      doc
        .moveDown(0.15)
        .fillColor(accentText)
        .font(fonts.bold)
        .fontSize(11.5)
        .text(roleTitle, textStartX, doc.y, { width: headerTextWidth });
    }

    const metaParts = [];
    if (location) metaParts.push(location);
    if (contactEmail) metaParts.push(contactEmail);
    if (metaParts.length) {
      doc
        .moveDown(0.22)
        .fillColor(headerMuted)
        .font(fonts.regular)
        .fontSize(9.5)
        .text(metaParts.join('  ·  '), textStartX, doc.y, { width: headerTextWidth });
    }

    if (headerLinks.length) {
      let curX = textStartX;
      let curY = doc.y + 5;
      doc.font(fonts.regular).fontSize(8.8);

      headerLinks.slice(0, 6).forEach((item, index) => {
        const text = index < Math.min(headerLinks.length, 6) - 1 ? `${item.label}   ` : item.label;
        const w = doc.widthOfString(text);
        if (curX + w > pageWidth - marginRight && curX > textStartX) {
          curX = textStartX;
          curY += 12;
        }
        doc.fillColor(headerLinkColor).text(item.label, curX, curY, {
          link: item.url,
          underline: true,
          lineBreak: false,
        });
        curX += w;
      });
      doc.y = curY + 14;
    }

    doc.y = Math.max(doc.y + 14, headerHeight + 18);

    /* ---------------------------------------------------------------- */
    /* Section Helpers                                                  */
    /* ---------------------------------------------------------------- */
    const sectionGap = compact ? 12 : 17;
    const itemGap = compact ? 9 : 13;

    const drawSectionHeading = (label) => {
      ensureSpace(62);
      doc.y += sectionGap * 0.35;
      const y = doc.y;
      doc.save();
      doc.rect(marginLeft, y + 1.5, 3.5, 13).fill(accent);
      doc.restore();
      doc
        .fillColor(palette.ink)
        .font(fonts.bold)
        .fontSize(11.8)
        .text(label.toUpperCase(), marginLeft + 10, y, {
          width: contentWidth - 10,
          characterSpacing: 0.85,
        });
      const ruleY = doc.y + 3;
      doc.save();
      doc
        .moveTo(marginLeft, ruleY)
        .lineTo(pageWidth - marginRight, ruleY)
        .lineWidth(palette.brutalBorder ? 1.2 : 0.65)
        .strokeColor(palette.line)
        .stroke();
      doc.restore();
      doc.y = ruleY + (compact ? 7 : 10);
    };

    /* ---------------------------------------------------------------- */
    /* Individual Section Renderers                                     */
    /* ---------------------------------------------------------------- */
    const renderAbout = () => {
      if (!summary && !bio) return;
      drawSectionHeading('About');
      if (summary) {
        ensureSpace(36);
        doc
          .fillColor(palette.ink)
          .font(fonts.bold)
          .fontSize(10.4)
          .text(summary, marginLeft, doc.y, { width: contentWidth, lineGap: 2.5 });
        if (bio && bio !== summary) doc.moveDown(0.42);
      }
      if (bio && bio !== summary) {
        ensureSpace(42);
        doc
          .fillColor(palette.body)
          .font(fonts.regular)
          .fontSize(9.8)
          .text(bio, marginLeft, doc.y, { width: contentWidth, lineGap: 2.5 });
      }
      doc.y += sectionGap * 0.5;
    };

    const renderSkills = () => {
      const skills = (portfolio.skills || []).filter((s) => s?.name?.trim());
      if (!skills.length) return;
      drawSectionHeading('Skills & Core Stack');

      const technical = skills.filter((s) => s.category !== 'soft').map((s) => s.name.trim());
      const soft = skills.filter((s) => s.category === 'soft').map((s) => s.name.trim());

      const drawSkillPills = (groupTitle, list) => {
        if (!list.length) return;
        ensureSpace(34);
        doc
          .fillColor(accentText)
          .font(fonts.bold)
          .fontSize(9.3)
          .text(groupTitle, marginLeft, doc.y, { width: contentWidth });
        doc.moveDown(0.25);

        let pillX = marginLeft;
        let pillY = doc.y;
        const pillPadX = 7;
        const pillH = 16;

        doc.font(fonts.regular).fontSize(8.8);
        list.forEach((skillName) => {
          const textW = doc.widthOfString(skillName);
          const pillW = Math.min(contentWidth, textW + pillPadX * 2);
          if (pillX + pillW > pageWidth - marginRight && pillX > marginLeft) {
            pillX = marginLeft;
            pillY += pillH + 5;
            if (pillY + pillH > bottomLimit()) {
              doc.addPage();
              paintPageCanvas(true);
              pillY = doc.page.margins.top;
            }
          }
          doc.save();
          doc
            .roundedRect(pillX, pillY, pillW, pillH, palette.brutalBorder ? 0 : 4)
            .fillAndStroke(palette.cardBg, palette.line);
          doc.restore();
          doc
            .fillColor(palette.ink)
            .font(fonts.regular)
            .fontSize(8.8)
            .text(skillName, pillX + pillPadX, pillY + 3.5, {
              width: pillW - pillPadX * 2,
              lineBreak: false,
            });
          pillX += pillW + 5;
        });

        doc.y = pillY + pillH + 7;
      };

      drawSkillPills('Technical Skills', technical);
      drawSkillPills('Professional Strengths & Soft Skills', soft);
      doc.y += sectionGap * 0.35;
    };

    const renderProjects = () => {
      const projects = (portfolio.projects || []).filter(
        (p) => p?.name?.trim() || p?.description?.trim() || p?.shortDescription?.trim()
      );
      if (!projects.length) return;
      drawSectionHeading('Projects');

      projects.forEach((project, idx) => {
        ensureSpace(88);

        const cardPad = 11;
        const innerX = marginLeft + cardPad;
        const innerW = contentWidth - cardPad * 2;
        const cardTop = doc.y;

        // Subtle left accent stripe for each project block
        doc.save();
        doc.rect(marginLeft, cardTop + 2, 2.5, 14).fill(accent);
        doc.restore();

        const titleLine = project.name?.trim() || 'Untitled Project';
        const categoryBadge = project.category?.trim() ? `  ·  ${project.category.trim()}` : '';
        doc
          .fillColor(palette.ink)
          .font(fonts.bold)
          .fontSize(11)
          .text(titleLine, innerX, cardTop, {
            continued: Boolean(categoryBadge),
            width: innerW,
          });
        if (categoryBadge) {
          doc.fillColor(accentText).font(fonts.regular).fontSize(9.2).text(categoryBadge);
        }

        // Clickable Live Demo & GitHub Repository URLs
        const projLinks = [];
        if (project.projectUrl) {
          projLinks.push({
            label: `Live Demo: ${cleanUrlDisplay(project.projectUrl)}`,
            url: project.projectUrl,
          });
        }
        if (project.githubUrl) {
          projLinks.push({
            label: `GitHub: ${cleanUrlDisplay(project.githubUrl)}`,
            url: project.githubUrl,
          });
        }

        if (projLinks.length) {
          let linkX = innerX;
          let linkY = doc.y + 1.5;
          doc.font(fonts.regular).fontSize(8.8);
          projLinks.forEach((lnk) => {
            const labelWithGap = `${lnk.label}    `;
            const w = doc.widthOfString(labelWithGap);
            if (linkX + w > marginLeft + contentWidth && linkX > innerX) {
              linkX = innerX;
              linkY += 12;
            }
            doc.fillColor(accentText).text(lnk.label, linkX, linkY, {
              link: lnk.url,
              underline: true,
              lineBreak: false,
            });
            linkX += w;
          });
          doc.y = linkY + 13;
        } else {
          doc.moveDown(0.2);
        }

        const shortDesc = project.shortDescription?.trim() || '';
        const fullDesc = project.description?.trim() || '';
        if (shortDesc && shortDesc !== fullDesc) {
          ensureSpace(26);
          doc
            .fillColor(palette.ink)
            .font(fonts.bold)
            .fontSize(9.5)
            .text(shortDesc, innerX, doc.y, { width: innerW, lineGap: 2 });
          if (fullDesc) doc.moveDown(0.18);
        }

        if (fullDesc) {
          ensureSpace(34);
          doc
            .fillColor(palette.body)
            .font(fonts.regular)
            .fontSize(9.5)
            .text(fullDesc, innerX, doc.y, { width: innerW, lineGap: 2.2 });
        }

        if (project.contributions?.trim()) {
          ensureSpace(28);
          doc
            .moveDown(0.2)
            .fillColor(palette.ink)
            .font(fonts.bold)
            .fontSize(9.2)
            .text('Key Contributions: ', innerX, doc.y, { continued: true, width: innerW })
            .font(fonts.regular)
            .fillColor(palette.body)
            .text(project.contributions.trim(), { lineGap: 2 });
        }

        const features = (project.features || []).filter(Boolean);
        if (features.length) {
          doc.moveDown(0.2);
          features.slice(0, 6).forEach((feat) => {
            ensureSpace(20);
            doc
              .fillColor(accentText)
              .font(fonts.bold)
              .fontSize(9.2)
              .text('•  ', innerX + 4, doc.y, { continued: true, width: innerW - 4 })
              .fillColor(palette.body)
              .font(fonts.regular)
              .text(feat, { lineGap: 1.5 });
          });
        }

        if (project.technicalDetails?.trim()) {
          ensureSpace(32);
          doc
            .moveDown(0.2)
            .fillColor(palette.ink)
            .font(fonts.bold)
            .fontSize(9)
            .text('Technical Highlights: ', innerX, doc.y, { continued: true, width: innerW })
            .font(fonts.regular)
            .fillColor(palette.muted)
            .text(project.technicalDetails.trim(), { lineGap: 1.8 });
        }

        const techs = (project.technologies || []).filter(Boolean);
        if (techs.length) {
          ensureSpace(20);
          doc
            .moveDown(0.22)
            .fillColor(accentText)
            .font(fonts.bold)
            .fontSize(8.8)
            .text(`Technologies: ${techs.join('  ·  ')}`, innerX, doc.y, { width: innerW });
        }

        const shotBuffers = projectScreenshotBuffers.get(idx) || [];
        if (shotBuffers.length) {
          ensureSpace(126);
          const shotTop = doc.y + 6;
          let renderedAny = false;
          shotBuffers.slice(0, 2).forEach((buf, sIdx) => {
            try {
              const slotW = shotBuffers.length > 1 ? (innerW - 10) / 2 : Math.min(240, innerW);
              const slotX = innerX + sIdx * (slotW + 10);
              doc.save();
              doc.roundedRect(slotX, shotTop, slotW, 108, 4).strokeColor(palette.line).lineWidth(0.6).stroke();
              doc.restore();
              doc.image(buf, slotX + 2, shotTop + 2, {
                fit: [slotW - 4, 104],
                align: 'center',
                valign: 'center',
              });
              renderedAny = true;
            } catch {
              // Skip undecodable image gracefully
            }
          });
          if (renderedAny) {
            doc.y = shotTop + 114;
          }
        }

        if (idx < projects.length - 1) {
          const sepY = doc.y + itemGap * 0.55;
          doc.save();
          doc
            .moveTo(innerX, sepY)
            .lineTo(marginLeft + contentWidth, sepY)
            .lineWidth(0.45)
            .strokeColor(palette.line)
            .stroke();
          doc.restore();
          doc.y = sepY + itemGap * 0.55;
        } else {
          doc.y += sectionGap * 0.5;
        }
      });
    };

    const renderExperience = () => {
      const items = (portfolio.experience || []).filter((e) => e?.role?.trim() || e?.organization?.trim());
      if (!items.length) return;
      drawSectionHeading('Experience');

      items.forEach((exp, idx) => {
        ensureSpace(64);
        const role = exp.role?.trim() || 'Contributor';
        const org = exp.organization?.trim() || '';
        const dateRange = [exp.startDate?.trim(), exp.endDate?.trim() || (exp.startDate ? 'Present' : '')]
          .filter(Boolean)
          .join(' – ');

        const topY = doc.y;
        doc
          .fillColor(palette.ink)
          .font(fonts.bold)
          .fontSize(10.6)
          .text(`${role}${org ? ` · ${org}` : ''}`, marginLeft, topY, { width: contentWidth * 0.72 });

        if (dateRange) {
          doc
            .fillColor(palette.muted)
            .font(fonts.regular)
            .fontSize(9)
            .text(dateRange, marginLeft + contentWidth * 0.72, topY + 1, {
              width: contentWidth * 0.28,
              align: 'right',
            });
        }
        doc.y = Math.max(doc.y, topY + 15);

        if (exp.responsibilities?.trim()) {
          doc
            .fillColor(palette.body)
            .font(fonts.regular)
            .fontSize(9.5)
            .text(exp.responsibilities.trim(), marginLeft, doc.y, { width: contentWidth, lineGap: 2 });
        }

        if (exp.achievements?.trim()) {
          ensureSpace(26);
          doc
            .moveDown(0.18)
            .fillColor(palette.ink)
            .font(fonts.bold)
            .fontSize(9.2)
            .text('Achievements: ', marginLeft, doc.y, { continued: true, width: contentWidth })
            .font(fonts.regular)
            .fillColor(palette.body)
            .text(exp.achievements.trim(), { lineGap: 2 });
        }

        doc.y += idx < items.length - 1 ? itemGap : sectionGap * 0.5;
      });
    };

    const renderEducation = () => {
      const items = (portfolio.education || []).filter((e) => e?.institution?.trim() || e?.degree?.trim());
      if (!items.length) return;
      drawSectionHeading('Education');

      items.forEach((edu, idx) => {
        ensureSpace(56);
        const degreeLine =
          [edu.degree?.trim(), edu.field?.trim()].filter(Boolean).join(' in ') || edu.institution?.trim();
        const dates = [edu.startDate?.trim(), edu.endDate?.trim()].filter(Boolean).join(' – ');
        const topY = doc.y;

        doc
          .fillColor(palette.ink)
          .font(fonts.bold)
          .fontSize(10.5)
          .text(degreeLine, marginLeft, topY, { width: contentWidth * 0.74 });

        if (dates) {
          doc
            .fillColor(palette.muted)
            .font(fonts.regular)
            .fontSize(9)
            .text(dates, marginLeft + contentWidth * 0.74, topY + 1, {
              width: contentWidth * 0.26,
              align: 'right',
            });
        }
        doc.y = Math.max(doc.y, topY + 14);

        const subParts = [];
        if (edu.institution?.trim() && edu.degree?.trim()) subParts.push(edu.institution.trim());
        if (edu.grade?.trim()) subParts.push(`Grade / CGPA: ${edu.grade.trim()}`);
        if (subParts.length) {
          doc
            .fillColor(accentText)
            .font(fonts.regular)
            .fontSize(9.3)
            .text(subParts.join('  ·  '), marginLeft, doc.y, { width: contentWidth });
        }

        if (edu.achievements?.trim()) {
          doc
            .moveDown(0.18)
            .fillColor(palette.body)
            .font(fonts.regular)
            .fontSize(9.3)
            .text(edu.achievements.trim(), marginLeft, doc.y, { width: contentWidth, lineGap: 2 });
        }

        doc.y += idx < items.length - 1 ? itemGap : sectionGap * 0.5;
      });
    };

    const renderAchievements = () => {
      const items = (portfolio.achievements || []).filter((a) => a?.title?.trim());
      if (!items.length) return;
      drawSectionHeading('Certifications & Achievements');

      items.forEach((ach, idx) => {
        ensureSpace(46);
        const meta = [ach.issuer?.trim(), ach.date?.trim()].filter(Boolean).join(' · ');
        doc
          .fillColor(palette.ink)
          .font(fonts.bold)
          .fontSize(10)
          .text(ach.title.trim(), marginLeft, doc.y, {
            continued: Boolean(meta),
            width: contentWidth,
          });
        if (meta) {
          doc.fillColor(accentText).font(fonts.regular).fontSize(9.2).text(`  —  ${meta}`);
        }
        if (ach.description?.trim()) {
          doc
            .moveDown(0.15)
            .fillColor(palette.body)
            .font(fonts.regular)
            .fontSize(9.3)
            .text(ach.description.trim(), marginLeft, doc.y, { width: contentWidth, lineGap: 1.8 });
        }
        doc.y += idx < items.length - 1 ? itemGap * 0.85 : sectionGap * 0.5;
      });
    };

    const renderContact = () => {
      const contactRows = [];
      if (contactEmail) contactRows.push({ label: 'Email', text: contactEmail, url: `mailto:${contactEmail}` });
      if (location) contactRows.push({ label: 'Location', text: location, url: null });
      if (social.website) contactRows.push({ label: 'Website', text: cleanUrlDisplay(social.website), url: social.website });
      if (social.linkedin) contactRows.push({ label: 'LinkedIn', text: cleanUrlDisplay(social.linkedin), url: social.linkedin });
      if (social.github) contactRows.push({ label: 'GitHub', text: cleanUrlDisplay(social.github), url: social.github });
      if (social.twitter) contactRows.push({ label: 'X / Twitter', text: cleanUrlDisplay(social.twitter), url: social.twitter });
      (profile.links || []).forEach((lnk) => {
        if (lnk?.url) {
          contactRows.push({
            label: lnk.label?.trim() || 'Link',
            text: cleanUrlDisplay(lnk.url),
            url: lnk.url,
          });
        }
      });
      if (publicUrl) {
        contactRows.push({ label: 'Portfolio URL', text: cleanUrlDisplay(publicUrl), url: publicUrl });
      }

      if (!contactRows.length) return;
      drawSectionHeading('Contact & Links');
      ensureSpace(Math.min(180, contactRows.length * 16 + 18));

      contactRows.forEach((row) => {
        ensureSpace(20);
        const rowY = doc.y;
        doc
          .fillColor(palette.muted)
          .font(fonts.bold)
          .fontSize(9.2)
          .text(`${row.label}:`, marginLeft, rowY, { width: 108 });
        doc
          .fillColor(row.url ? accentText : palette.ink)
          .font(fonts.regular)
          .fontSize(9.4)
          .text(row.text, marginLeft + 112, rowY, {
            width: contentWidth - 112,
            link: row.url || undefined,
            underline: Boolean(row.url),
          });
        doc.y = Math.max(doc.y, rowY + 14.5);
      });
    };

    const sectionRenderers = {
      about: renderAbout,
      skills: renderSkills,
      projects: renderProjects,
      experience: renderExperience,
      education: renderEducation,
      achievements: renderAchievements,
      contact: renderContact,
    };

    const orderedSections =
      Array.isArray(portfolio.visibleSections) && portfolio.visibleSections.length
        ? [...portfolio.visibleSections].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        : SECTION_DEFINITIONS.map((def, idx) => ({ id: def.id, visible: true, order: idx }));

    // Ensure every standard portfolio section renders even if an older draft omitted an entry in visibleSections
    const seenSectionIds = new Set(orderedSections.map((s) => s.id));
    SECTION_DEFINITIONS.forEach((def, idx) => {
      if (!seenSectionIds.has(def.id)) {
        orderedSections.push({ id: def.id, visible: true, order: 100 + idx });
      }
    });

    orderedSections.forEach((sec) => {
      if (sec.visible === false) return;
      const fn = sectionRenderers[sec.id];
      if (fn) fn();
    });

    /* ---------------------------------------------------------------- */
    /* Page Footers (`Page X of Y`)                                     */
    /* ---------------------------------------------------------------- */
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      const footerY = pageHeight - 32;
      doc.save();
      doc
        .moveTo(marginLeft, footerY - 6)
        .lineTo(pageWidth - marginRight, footerY - 6)
        .lineWidth(0.5)
        .strokeColor(palette.line)
        .stroke();
      doc
        .fillColor(palette.muted)
        .font(fonts.regular)
        .fontSize(8.2)
        .text(`${fullName} · ${templateMeta.name || 'Portfolio'}`, marginLeft, footerY, {
          width: contentWidth * 0.65,
          lineBreak: false,
        });
      doc
        .fillColor(palette.muted)
        .font(fonts.regular)
        .fontSize(8.2)
        .text(`Page ${i + 1} of ${range.count}`, marginLeft + contentWidth * 0.65, footerY, {
          width: contentWidth * 0.35,
          align: 'right',
          lineBreak: false,
        });
      doc.restore();
    }

    doc.end();
  });
};
