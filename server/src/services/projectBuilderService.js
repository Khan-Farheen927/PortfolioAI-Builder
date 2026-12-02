import { z } from 'zod';
import { callGemini, isAiEnabled, parseJsonFromText, AiUnavailableError } from './geminiService.js';
import { sanitizeText, sanitizeStringArray, sanitizeUrl } from '../utils/sanitize.js';

const aiProjectOutputSchema = z.object({
  title: z.string().min(2).max(160),
  alternativeTitles: z.array(z.string().max(160)).max(5).default([]),
  tagline: z.string().max(240).default(''),
  description: z.string().min(20).max(2500),
  features: z.array(z.string().max(220)).min(2).max(12),
  technologies: z.array(z.string().max(60)).max(20).default([]),
  technicalDetails: z.string().max(4000).default(''),
  contributions: z.string().max(1500).default(''),
  documentation: z.string().max(10000).default(''),
});

/**
 * Deterministic architectural blueprint generator used only when `GEMINI_API_KEY`
 * is not configured on the server, clearly labelled `source: "blueprint"`.
 */
export const buildDeterministicProjectSpec = ({
  idea,
  description = '',
  category = 'Full-Stack Web App',
  technologies = [],
}) => {
  const cleanIdea = sanitizeText(idea, 160) || 'Portfolio Engineering Project';
  const cleanCategory = sanitizeText(category, 100) || 'Full-Stack Web App';
  const baseStack = sanitizeStringArray(technologies, { maxItems: 15, maxLength: 60 });
  const stack =
    baseStack.length > 0
      ? baseStack
      : ['React', 'Node.js', 'Express', 'MongoDB', 'Tailwind CSS'];

  const title = cleanIdea.replace(/^\w/, (c) => c.toUpperCase());
  const alternativeTitles = [
    `${title} Studio`,
    `${title} — ${cleanCategory}`,
    `${title} Platform`,
  ];
  const tagline = `A ${cleanCategory.toLowerCase()} built with ${stack.slice(0, 3).join(', ')} focused on reliability, clean UX, and maintainable architecture.`;

  const userContext = sanitizeText(description, 1200);
  const fullDescription = userContext
    ? `${userContext} Built as a structured ${cleanCategory.toLowerCase()} using ${stack.join(', ')}, with modular components, validated API boundaries, and responsive workflows.`
    : `${title} is a ${cleanCategory.toLowerCase()} designed with ${stack.join(', ')} to streamline core user workflows through clean validation, structured state management, and responsive interfaces.`;

  const features = [
    `Responsive user workflow tailored for ${cleanCategory.toLowerCase()} use cases`,
    `Input validation and structured error handling across client and API layers`,
    `Modular ${stack.slice(0, 2).join(' + ')} architecture with clear separation of concerns`,
    `Searchable, filterable views with accessible keyboard and mobile navigation`,
    `Documented configuration, environment setup, and integration test checklist`,
  ];

  const technicalDetails =
    `Designed around a layered ${stack.join(', ')} stack. ` +
    `Client state is kept predictable with explicit loading/error boundaries, while backend routes validate payloads and enforce ownership rules before persistence.`;

  const contributions =
    `Planned the data model, designed the ${cleanCategory.toLowerCase()} user flows, and documented the API contracts and deployment checklist.`;

  const documentation = [
    `# ${title}`,
    ``,
    `> ${tagline}`,
    ``,
    `## Overview`,
    fullDescription,
    ``,
    `## Key Features`,
    ...features.map((f) => `- ${f}`),
    ``,
    `## Tech Stack`,
    stack.map((t) => `- **${t}**`).join('\n'),
    ``,
    `## Technical Architecture`,
    technicalDetails,
    ``,
    `## Getting Started (Project Blueprint)`,
    `1. Configure environment variables for your ${stack[0] || 'application'} workspace.`,
    `2. Implement the core domain models and API endpoints outlined above.`,
    `3. Link your live repository and deployment URLs once your build is hosted.`,
  ].join('\n');

  return {
    title,
    alternativeTitles,
    tagline,
    description: sanitizeText(fullDescription, 2500),
    features,
    technologies: stack,
    technicalDetails,
    contributions,
    documentation,
    source: 'blueprint',
    model: 'deterministic-blueprint',
  };
};

/**
 * Generates a rich, portfolio-ready project specification & technical README
 * blueprint from the user's project idea, description, category, and tech stack.
 *
 * Honesty invariant: frames output strictly as a structured project showcase
 * & architectural documentation blueprint — never claims to be compiled code.
 */
export const generateAiProjectSpec = async ({
  idea,
  description = '',
  category = 'Full-Stack Web App',
  technologies = [],
  regenerateHint = '',
}) => {
  const cleanIdea = sanitizeText(idea, 300);
  const cleanDescription = sanitizeText(description, 1800);
  const cleanCategory = sanitizeText(category, 100) || 'Full-Stack Web App';
  const cleanStack = sanitizeStringArray(technologies, { maxItems: 18, maxLength: 60 });
  const cleanHint = sanitizeText(regenerateHint, 400);

  if (!isAiEnabled()) {
    return buildDeterministicProjectSpec({
      idea: cleanIdea,
      description: cleanDescription,
      category: cleanCategory,
      technologies: cleanStack,
    });
  }

  const prompt = [
    'You are a senior software architect and technical portfolio editor.',
    'Turn the user’s project idea and notes into a factual, portfolio-ready project showcase specification and technical README blueprint.',
    'IMPORTANT RULES:',
    '1. Do NOT invent fake production user counts, fake revenue, or fake company endorsements.',
    '2. Frame technical details and documentation honestly as a structured software specification & portfolio case study.',
    '3. Return ONLY valid JSON matching this exact structure:',
    '{"title":"Polished Project Title","alternativeTitles":["Option 1","Option 2","Option 3"],"tagline":"One crisp sentence","description":"2-4 concrete sentences explaining the problem solved, workflow, and architecture","features":["Feature 1","Feature 2","Feature 3","Feature 4","Feature 5"],"technologies":["Tech 1","Tech 2"],"technicalDetails":"1-2 paragraphs covering system architecture, data model, validation, and state/API design","contributions":"1-2 sentences describing engineering ownership","documentation":"Markdown README blueprint with ## Overview, ## Key Features, ## Architecture, and ## Implementation Roadmap"}',
    '',
    `Project Idea: ${cleanIdea}`,
    `Category: ${cleanCategory}`,
    cleanDescription ? `User Description / Context: ${cleanDescription}` : '',
    cleanStack.length ? `Preferred Tech Stack: ${cleanStack.join(', ')}` : '',
    cleanHint ? `Refinement Focus: ${cleanHint}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const { text, model } = await callGemini({
      prompt,
      system:
        'You produce structured JSON portfolio project specifications and architectural documentation blueprints. Reply with JSON only.',
      json: true,
      temperature: 0.55,
      maxOutputTokens: 2000,
    });

    const parsed = parseJsonFromText(text);
    const validated = aiProjectOutputSchema.safeParse(parsed);

    if (!validated.success) {
      // If the stub or model returned a generic JSON payload or malformed shape, fall back cleanly
      const fallback = buildDeterministicProjectSpec({
        idea: cleanIdea,
        description: cleanDescription,
        category: cleanCategory,
        technologies: cleanStack,
      });
      if (parsed && typeof parsed.text === 'string' && parsed.text.trim().length > 20) {
        fallback.description = sanitizeText(parsed.text, 2500);
        fallback.source = 'ai';
        fallback.model = model || '';
      }
      return fallback;
    }

    const d = validated.data;
    return {
      title: sanitizeText(d.title, 160),
      alternativeTitles: sanitizeStringArray(d.alternativeTitles, { maxItems: 5, maxLength: 160 }),
      tagline: sanitizeText(d.tagline, 240),
      description: sanitizeText(d.description, 2500),
      features: sanitizeStringArray(d.features, { maxItems: 10, maxLength: 220 }),
      technologies: sanitizeStringArray(
        d.technologies.length ? d.technologies : cleanStack,
        { maxItems: 20, maxLength: 60 }
      ),
      technicalDetails: sanitizeText(d.technicalDetails, 4000),
      contributions: sanitizeText(d.contributions, 1500),
      documentation: sanitizeText(d.documentation, 10000),
      source: 'ai',
      model: model || '',
    };
  } catch (err) {
    if (err instanceof AiUnavailableError && ['QUOTA', 'RATE'].includes(err.code)) {
      throw err;
    }
    return buildDeterministicProjectSpec({
      idea: cleanIdea,
      description: cleanDescription,
      category: cleanCategory,
      technologies: cleanStack,
    });
  }
};

export const normalizeGeneratedProjectInput = (body = {}) => ({
  idea: sanitizeText(body.idea, 400),
  promptDescription: sanitizeText(body.promptDescription ?? body.descriptionPrompt ?? '', 2000),
  category: sanitizeText(body.category, 100) || 'Full-Stack Web App',
  title: sanitizeText(body.title, 160),
  alternativeTitles: sanitizeStringArray(body.alternativeTitles, { maxItems: 5, maxLength: 160 }),
  tagline: sanitizeText(body.tagline, 240),
  description: sanitizeText(body.description, 2500),
  technologies: sanitizeStringArray(body.technologies, { maxItems: 20, maxLength: 60 }),
  features: sanitizeStringArray(body.features, { maxItems: 12, maxLength: 220 }),
  technicalDetails: sanitizeText(body.technicalDetails, 4000),
  documentation: sanitizeText(body.documentation, 10000),
  contributions: sanitizeText(body.contributions, 1500),
  githubUrl: sanitizeUrl(body.githubUrl),
  projectUrl: sanitizeUrl(body.projectUrl),
  coverUrl: sanitizeUrl(body.coverUrl),
  screenshots: Array.isArray(body.screenshots)
    ? body.screenshots.slice(0, 10).map((s) => sanitizeUrl(s)).filter(Boolean)
    : [],
});
