import os from 'node:os';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';
import type { ExperienceItem, ProjectItem, UserProfile } from '../types.ts';

const KNOWN_LANGUAGES = [
  'TypeScript',
  'JavaScript',
  'Python',
  'Go',
  'Golang',
  'Java',
  'C++',
  'C#',
  'Rust',
  'Ruby',
  'PHP',
  'Kotlin',
  'Swift',
  'SQL',
  'Haskell',
  'Scala',
];

const KNOWN_FRAMEWORKS = [
  'React',
  'Next.js',
  'Node.js',
  'Express',
  'NestJS',
  'FastAPI',
  'Django',
  'Flask',
  'Spring Boot',
  'Vue',
  'Angular',
  'Tailwind CSS',
  'GraphQL',
  'PyTorch',
  'TensorFlow',
  'LangChain',
  'Electron',
  'Redux',
];

const KNOWN_DATABASES = [
  'PostgreSQL',
  'Postgres',
  'MongoDB',
  'MySQL',
  'Redis',
  'SQLite',
  'ClickHouse',
  'DynamoDB',
  'Firebase',
  'Supabase',
  'Elasticsearch',
  'Pinecone',
  'Qdrant',
];

const KNOWN_SKILLS = [
  'REST APIs',
  'Docker',
  'Kubernetes',
  'AWS',
  'GCP',
  'Azure',
  'CI/CD',
  'Git',
  'Linux',
  'Microservices',
  'System Design',
  'AI Integration',
  'LLMs',
  'RAG',
  'Computer Vision',
  'MLOps',
  'OpenTelemetry',
  'Terraform',
  'Full-Stack Development',
  'Frontend Development',
  'Backend Development',
];

const INTEREST_KEYWORDS = [
  'Generative AI',
  'Artificial Intelligence',
  'SaaS',
  'Developer Tools',
  'Fintech',
  'HealthTech',
  'EdTech',
  'HRTech',
  'E-commerce',
  'Open Source',
  'Cloud Infrastructure',
];

const MAX_PDF_PAGES = 10;
const MAX_OCR_PAGES = 6;
const MAX_OCR_IMAGE_DIM = 1600;
const MIN_PAGE_ALNUM_CHARS = 30;
const MIN_PAGE_WORDS = 5;

export interface ResumeExtractionProgress {
  stage: 'pdf_text' | 'ocr_init' | 'ocr_render' | 'ocr_recognize' | 'complete';
  percent: number;
  page?: number;
  totalPages?: number;
  message: string;
}

export interface PdfExtractionResult {
  text: string;
  extractionMethod: 'pdf_text' | 'ocr' | 'hybrid';
  ocrUsed: boolean;
  totalPages: number;
  pagesProcessed: number;
  ocrPagesCount: number;
  skippedPages: number[];
  warnings: string[];
}

export class ResumeExtractionError extends Error {
  status: number;
  constructor(message: string, status = 422) {
    super(message);
    this.name = 'ResumeExtractionError';
    this.status = status;
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchVocabulary(text: string, vocabulary: string[]): string[] {
  const found: string[] = [];
  for (const term of vocabulary) {
    const pattern = new RegExp(`(^|[^a-zA-Z0-9+#.])${escapeRegex(term)}([^a-zA-Z0-9+#.]|$)`, 'i');
    if (pattern.test(text)) {
      const normalized = term === 'Golang' ? 'Go' : term === 'Postgres' ? 'PostgreSQL' : term;
      if (!found.includes(normalized)) {
        found.push(normalized);
      }
    }
  }
  return found;
}

function hasSufficientText(text: string): boolean {
  const alnum = text.replace(/[^a-zA-Z0-9]/g, '');
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-Z0-9]{2,}/.test(w));
  return alnum.length >= MIN_PAGE_ALNUM_CHARS && words.length >= MIN_PAGE_WORDS;
}

function isValidPdfSignature(buffer: Buffer): boolean {
  if (!buffer || buffer.length < 8) return false;
  const header = buffer.subarray(0, 1024).toString('latin1');
  return header.includes('%PDF-');
}

export async function extractResumeTextWithFallback(
  buffer: Buffer,
  onProgress?: (event: ResumeExtractionProgress) => void,
): Promise<PdfExtractionResult> {
  if (!isValidPdfSignature(buffer)) {
    throw new ResumeExtractionError(
      'Unsupported or invalid file format. Please upload a genuine PDF file (.pdf).',
      400,
    );
  }

  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data: uint8,
    useSystemFonts: true,
    disableFontFace: true,
  });

  const warnings: string[] = [];
  const skippedPages: number[] = [];

  try {
    let pdfDoc: Awaited<typeof loadingTask.promise>;
    try {
      pdfDoc = await loadingTask.promise;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg = err instanceof Error ? err.message : '';
      if (name === 'PasswordException' || /password/i.test(msg)) {
        throw new ResumeExtractionError(
          'This PDF is password-protected. Please unlock it or paste your resume text instead.',
          422,
        );
      }
      throw new ResumeExtractionError(
        'This PDF file appears corrupted or uses an unsupported PDF encoding.',
        422,
      );
    }

    const totalPages = pdfDoc.numPages;
    if (totalPages === 0) {
      throw new ResumeExtractionError('The uploaded PDF contains zero pages.', 422);
    }

    const pagesToProcess = Math.min(totalPages, MAX_PDF_PAGES);
    if (totalPages > MAX_PDF_PAGES) {
      warnings.push(
        `Only the first ${MAX_PDF_PAGES} of ${totalPages} pages were processed for resume extraction.`,
      );
    }

    const pageTexts: string[] = new Array(pagesToProcess).fill('');
    const pagesNeedingOcr: number[] = [];

    // 1. Primary extraction: PDF.js selectable text across all pages
    for (let pageNum = 1; pageNum <= pagesToProcess; pageNum += 1) {
      onProgress?.({
        stage: 'pdf_text',
        percent: Math.round(15 + (pageNum / pagesToProcess) * 20),
        page: pageNum,
        totalPages: pagesToProcess,
        message: `Extracting text from page ${pageNum} of ${pagesToProcess}...`,
      });

      try {
        const page = await pdfDoc.getPage(pageNum);
        const content = await page.getTextContent();
        const lines: string[] = [];
        let currentY: number | null = null;
        let currentLine: string[] = [];

        for (const item of content.items) {
          if (!('str' in item)) continue;
          const textItem = item as { str: string; transform?: number[] };
          const y = Array.isArray(textItem.transform) ? Math.round(textItem.transform[5]) : null;
          if (currentY !== null && y !== null && Math.abs(y - currentY) > 4) {
            if (currentLine.length > 0) {
              lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
            }
            currentLine = [];
          }
          currentY = y;
          if (textItem.str.trim()) {
            currentLine.push(textItem.str.trim());
          }
        }
        if (currentLine.length > 0) {
          lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
        }

        const extractedPageText = lines.filter(Boolean).join('\n').trim();
        pageTexts[pageNum - 1] = extractedPageText;
        page.cleanup();

        if (!hasSufficientText(extractedPageText)) {
          pagesNeedingOcr.push(pageNum);
        }
      } catch {
        pagesNeedingOcr.push(pageNum);
      }
    }

    const combinedTextOnly = pageTexts.filter(Boolean).join('\n\n').trim();
    const needsAnyOcr = pagesNeedingOcr.length > 0 && (!hasSufficientText(combinedTextOnly) || pagesNeedingOcr.length > 0);

    // If all pages already yielded sufficient selectable text, return immediately without loading OCR
    if (!needsAnyOcr) {
      onProgress?.({
        stage: 'complete',
        percent: 100,
        page: pagesToProcess,
        totalPages: pagesToProcess,
        message: 'Text extracted successfully from PDF.',
      });
      return {
        text: combinedTextOnly,
        extractionMethod: 'pdf_text',
        ocrUsed: false,
        totalPages,
        pagesProcessed: pagesToProcess,
        ocrPagesCount: 0,
        skippedPages,
        warnings,
      };
    }

    // 2. Fallback: Render scanned/insufficient pages via PDF.js and run Tesseract.js OCR sequentially
    const ocrTargets = pagesNeedingOcr.slice(0, MAX_OCR_PAGES);
    if (pagesNeedingOcr.length > MAX_OCR_PAGES) {
      warnings.push(
        `OCR scanned the first ${MAX_OCR_PAGES} image-based pages; remaining scanned pages were skipped to protect memory.`,
      );
    }

    onProgress?.({
      stage: 'ocr_init',
      percent: 38,
      totalPages: ocrTargets.length,
      message: `Scanned or image-based content detected (${ocrTargets.length} page${ocrTargets.length === 1 ? '' : 's'}). Starting OCR...`,
    });

    let activeOcrIdx = 0;
    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    let ocrPagesSucceeded = 0;

    try {
      worker = await createWorker('eng', 1, {
        cachePath: os.tmpdir(),
        logger: (info) => {
          if (info.status === 'recognizing text' && typeof info.progress === 'number') {
            const pageSpan = 55 / Math.max(1, ocrTargets.length);
            const base = 40 + activeOcrIdx * pageSpan;
            const pct = Math.min(96, Math.round(base + info.progress * pageSpan));
            const targetPage = ocrTargets[activeOcrIdx] ?? 1;
            onProgress?.({
              stage: 'ocr_recognize',
              percent: pct,
              page: targetPage,
              totalPages: pagesToProcess,
              message: `Running OCR on page ${targetPage} of ${pagesToProcess} (${Math.round(info.progress * 100)}%)...`,
            });
          }
        },
      });
    } catch {
      if (hasSufficientText(combinedTextOnly)) {
        warnings.push(
          'OCR engine could not initialize for image-based pages; returning selectable PDF text only.',
        );
        return {
          text: combinedTextOnly,
          extractionMethod: 'pdf_text',
          ocrUsed: false,
          totalPages,
          pagesProcessed: pagesToProcess,
          ocrPagesCount: 0,
          skippedPages: ocrTargets,
          warnings,
        };
      }
      throw new ResumeExtractionError(
        'OCR initialization failed while processing your scanned PDF. Please paste your resume text or enter your profile manually.',
        422,
      );
    }

    interface PdfCanvasAndContext {
      canvas: HTMLCanvasElement & { toBuffer: (mime: string) => Buffer };
      context: CanvasRenderingContext2D;
    }
    interface PdfCanvasFactory {
      create: (width: number, height: number) => PdfCanvasAndContext;
      destroy: (canvasAndContext: PdfCanvasAndContext) => void;
    }
    const canvasFactory = pdfDoc.canvasFactory as unknown as PdfCanvasFactory;

    try {
      for (let i = 0; i < ocrTargets.length; i += 1) {
        const pageNum = ocrTargets[i];
        activeOcrIdx = i;
        const pageSpan = 55 / Math.max(1, ocrTargets.length);
        const renderPct = Math.min(95, Math.round(40 + i * pageSpan));

        onProgress?.({
          stage: 'ocr_render',
          percent: renderPct,
          page: pageNum,
          totalPages: pagesToProcess,
          message: `Rendering page ${pageNum} of ${pagesToProcess} for OCR...`,
        });

        let canvasAndContext: PdfCanvasAndContext | null = null;
        let page: Awaited<ReturnType<typeof pdfDoc.getPage>> | null = null;
        let pngBuffer: Buffer | null = null;

        try {
          page = await pdfDoc.getPage(pageNum);
          const baseViewport = page.getViewport({ scale: 1 });
          const maxDim = Math.max(baseViewport.width, baseViewport.height) || 800;
          // Bound rendered page pixel dimensions to avoid unnecessary high-res buffers in memory
          const scale = Math.min(2.0, Math.max(1.2, MAX_OCR_IMAGE_DIM / maxDim));
          const viewport = page.getViewport({ scale });
          const width = Math.max(1, Math.ceil(viewport.width));
          const height = Math.max(1, Math.ceil(viewport.height));

          canvasAndContext = canvasFactory.create(width, height);
          canvasAndContext.context.fillStyle = '#ffffff';
          canvasAndContext.context.fillRect(0, 0, width, height);

          await page.render({
            canvas: canvasAndContext.canvas,
            canvasContext: canvasAndContext.context,
            viewport,
          }).promise;

          pngBuffer = canvasAndContext.canvas.toBuffer('image/png');
        } catch {
          skippedPages.push(pageNum);
          warnings.push(`Page ${pageNum} could not be rendered for OCR and was skipped.`);
          continue;
        } finally {
          if (canvasAndContext) {
            try {
              canvasFactory.destroy(canvasAndContext);
            } catch {
              // Ignore canvas cleanup failure
            }
          }
          if (page) {
            try {
              page.cleanup();
            } catch {
              // Ignore page cleanup failure
            }
          }
        }

        if (!pngBuffer) {
          skippedPages.push(pageNum);
          continue;
        }

        try {
          const recognized = await Promise.race([
            worker.recognize(pngBuffer),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('OCR page timeout')), 45_000),
            ),
          ]);
          const ocrPageText = (recognized.data.text || '')
            .replace(/\r/g, '')
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim();

          if (ocrPageText.length > (pageTexts[pageNum - 1] || '').length) {
            pageTexts[pageNum - 1] = ocrPageText;
          }
          if (ocrPageText.trim().length > 0) {
            ocrPagesSucceeded += 1;
          } else {
            skippedPages.push(pageNum);
            warnings.push(`No readable text was recognized on page ${pageNum}.`);
          }
        } catch {
          skippedPages.push(pageNum);
          warnings.push(`OCR failed on page ${pageNum} and that page was skipped.`);
        } finally {
          pngBuffer = null;
        }
      }
    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch {
          // Ignore terminate error
        }
      }
    }

    const finalText = pageTexts.filter(Boolean).join('\n\n').trim();
    const meaningfulChars = finalText.replace(/[^a-zA-Z0-9]/g, '').length;

    if (!finalText || meaningfulChars < 15) {
      throw new ResumeExtractionError(
        'Could not extract readable text from this PDF even after OCR (it may be blank, too low-resolution, or non-text). Please upload a clearer scan, paste your resume text, or enter details manually.',
        422,
      );
    }

    const hadPdfTextPages = pagesToProcess > pagesNeedingOcr.length;
    const extractionMethod: 'pdf_text' | 'ocr' | 'hybrid' =
      ocrPagesSucceeded > 0 && hadPdfTextPages
        ? 'hybrid'
        : ocrPagesSucceeded > 0
          ? 'ocr'
          : 'pdf_text';

    if (ocrPagesSucceeded > 0) {
      warnings.unshift(
        `OCR fallback extracted text from ${ocrPagesSucceeded} scanned page${ocrPagesSucceeded === 1 ? '' : 's'}. Review every field carefully before saving.`,
      );
    }

    onProgress?.({
      stage: 'complete',
      percent: 100,
      page: pagesToProcess,
      totalPages: pagesToProcess,
      message:
        ocrPagesSucceeded > 0
          ? 'OCR extraction complete.'
          : 'Text extraction complete.',
    });

    return {
      text: finalText,
      extractionMethod,
      ocrUsed: ocrPagesSucceeded > 0,
      totalPages,
      pagesProcessed: pagesToProcess,
      ocrPagesCount: ocrPagesSucceeded,
      skippedPages,
      warnings,
    };
  } finally {
    try {
      await loadingTask.destroy();
    } catch {
      // Ignore cleanup failure
    }
  }
}

export async function extractTextFromPdfBuffer(buffer: Buffer): Promise<string> {
  const result = await extractResumeTextWithFallback(buffer);
  return result.text;
}

function extractSections(rawText: string): Record<string, string[]> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const headings: Array<{ key: string; regex: RegExp }> = [
    { key: 'education', regex: /^(education|academic background|academics)$/i },
    { key: 'experience', regex: /^(experience|work experience|employment|professional experience)$/i },
    { key: 'internships', regex: /^(internships?|internship experience)$/i },
    { key: 'projects', regex: /^(projects|key projects|selected projects|personal projects)$/i },
    { key: 'skills', regex: /^(skills|technical skills|tech stack|technologies)$/i },
    { key: 'interests', regex: /^(interests|career interests|areas of interest)$/i },
  ];

  const sections: Record<string, string[]> = { header: [] };
  let activeKey = 'header';

  for (const line of lines) {
    const cleanLine = line.replace(/[:\-–]+$/, '').trim();
    const matchedHeading = headings.find((h) => h.regex.test(cleanLine));
    if (matchedHeading) {
      activeKey = matchedHeading.key;
      if (!sections[activeKey]) sections[activeKey] = [];
      continue;
    }
    if (!sections[activeKey]) sections[activeKey] = [];
    sections[activeKey].push(line);
  }

  return sections;
}

function parseProjects(projectLines: string[]): ProjectItem[] {
  if (!projectLines || projectLines.length === 0) return [];
  const projects: ProjectItem[] = [];
  let current: ProjectItem | null = null;

  for (const line of projectLines) {
    const isBullet = /^[-•*▪]/.test(line);
    if (!isBullet && line.length <= 90) {
      if (current && (current.title || current.description)) {
        projects.push(current);
      }
      const parts = line.split(/\s*[|–—-]\s*/);
      const title = parts[0].trim();
      const techPart = parts.slice(1).join(' ');
      const techs = [
        ...matchVocabulary(line, KNOWN_LANGUAGES),
        ...matchVocabulary(line, KNOWN_FRAMEWORKS),
        ...matchVocabulary(line, KNOWN_DATABASES),
      ];
      current = {
        title,
        description: techPart && techs.length === 0 ? techPart : '',
        technologies: Array.from(new Set(techs)),
      };
    } else if (current) {
      const clean = line.replace(/^[-•*▪]\s*/, '');
      current.description = current.description ? `${current.description} ${clean}` : clean;
      const lineTechs = [
        ...matchVocabulary(clean, KNOWN_LANGUAGES),
        ...matchVocabulary(clean, KNOWN_FRAMEWORKS),
        ...matchVocabulary(clean, KNOWN_DATABASES),
      ];
      current.technologies = Array.from(new Set([...current.technologies, ...lineTechs]));
    }
  }

  if (current && current.title) {
    projects.push(current);
  }

  return projects.slice(0, 6);
}

function parseExperiences(expLines: string[]): ExperienceItem[] {
  if (!expLines || expLines.length === 0) return [];
  const items: ExperienceItem[] = [];
  let current: ExperienceItem | null = null;

  for (const line of expLines) {
    const isBullet = /^[-•*▪]/.test(line);
    if (!isBullet && line.length <= 100) {
      if (current && current.role) {
        items.push(current);
      }
      const dateMatch = line.match(
        /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}\s*[-–—to]+\s*(?:Present|Current|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4})|\d{4}\s*[-–—]\s*(?:Present|\d{4}))/i,
      );
      const duration = dateMatch ? dateMatch[0].trim() : '';
      const stripped = duration ? line.replace(duration, '').trim() : line;
      const parts = stripped.split(/\s*(?:at|@|\||,|–|—|-)\s*/i).filter(Boolean);
      current = {
        role: parts[0] || stripped,
        company: parts[1] || '',
        duration,
        description: '',
      };
    } else if (current) {
      const clean = line.replace(/^[-•*▪]\s*/, '');
      current.description = current.description ? `${current.description} ${clean}` : clean;
    }
  }

  if (current && current.role) {
    items.push(current);
  }

  return items.slice(0, 5);
}

export function extractStructuredProfileFromText(
  rawText: string,
  fileName: string | null = null,
): UserProfile {
  const sections = extractSections(rawText);
  const headerLines = sections.header || [];

  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const email = emailMatch ? emailMatch[0] : '';

  let fullName = '';
  for (const line of headerLines.slice(0, 4)) {
    if (
      !line.includes('@') &&
      !line.includes('http') &&
      !/\d{6,}/.test(line) &&
      line.split(/\s+/).length >= 2 &&
      line.split(/\s+/).length <= 5 &&
      line.length <= 50
    ) {
      fullName = line.replace(/[|•].*$/, '').trim();
      break;
    }
  }

  const eduLines = sections.education || [];
  let education = '';
  let degree = '';
  for (const line of eduLines) {
    if (!degree && /(b\.?tech|b\.?e\.?|bachelor|m\.?tech|m\.?s\.?|master|bca|mca|b\.?sc|degree)/i.test(line)) {
      degree = line;
    } else if (!education && /(university|institute|college|iit|nit|iiit|bits|school)/i.test(line)) {
      education = line;
    }
  }
  if (!education && eduLines.length > 0) {
    education = eduLines[0];
  }

  const programmingLanguages = matchVocabulary(rawText, KNOWN_LANGUAGES);
  const frameworks = matchVocabulary(rawText, KNOWN_FRAMEWORKS);
  const databases = matchVocabulary(rawText, KNOWN_DATABASES);
  const skills = matchVocabulary(rawText, KNOWN_SKILLS);
  const careerInterests = matchVocabulary(rawText, INTEREST_KEYWORDS);

  const allExp = parseExperiences(sections.experience || []);
  const explicitInternships = parseExperiences(sections.internships || []);
  const internshipsFromExp = allExp.filter((item) => /intern/i.test(item.role));
  const workExperience = allExp.filter((item) => !/intern/i.test(item.role));
  const internships = [...explicitInternships, ...internshipsFromExp];

  const projects = parseProjects(sections.projects || []);

  return {
    fullName,
    email,
    education,
    degree,
    skills,
    programmingLanguages,
    frameworks,
    databases,
    workExperience,
    internships,
    projects,
    careerInterests,
    resumeFileName: fileName,
    resumeRawText: rawText,
    resumeExtractedAt: new Date().toISOString(),
  };
}
