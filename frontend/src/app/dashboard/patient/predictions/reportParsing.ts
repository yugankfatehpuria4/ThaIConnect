import type { OcrSummary } from './types';
import { patientProfile } from './sampleData';
import { addDays, computeRiskScore, daysBetween, getRiskLevel } from './utils';

// Reads lab values out of an uploaded report's text (image OCR or PDF).
export function extractNumber(text: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      return Number(match[1].replace(/,/g, ''));
    }
  }

  return null;
}

export function parseDateFromText(text: string) {
  const patterns = [
    /(?:last transfusion|transfusion date|date)\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i,
    /(?:last transfusion|transfusion date|date)\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    /(\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}\b)/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const parsed = new Date(match[1]);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed;
      }
    }
  }

  return null;
}

export function extractLabDisplayValue(value: number | null) {
  if (value === null) {
    return '—';
  }

  if (value >= 1000) {
    return `${Math.round(value / 1000)}k`;
  }

  return value.toFixed(value % 1 === 0 ? 0 : 1);
}

export function parseUploadedReport(text: string, fileName: string, sourceType: 'image' | 'pdf', pagesScanned: number): OcrSummary {
  const hemoglobin = extractNumber(text, [
    /(?:\bHb\b|Hgb|Hemoglobin)\D{0,20}(\d{1,2}(?:\.\d+)?)/i,
    /(?:hemoglobin|hb)\s*[:\-]?\s*(\d{1,2}(?:\.\d+)?)/i,
  ]);
  const platelets = extractNumber(text, [
    /(?:Platelets?|PLT)\D{0,20}(\d{2,6}(?:\.\d+)?)/i,
  ]);
  const ferritin = extractNumber(text, [
    /(?:Ferritin)\D{0,20}(\d{2,6}(?:\.\d+)?)/i,
  ]);

  const lastTransfusion = parseDateFromText(text);
  const baselineTransfusionDate = lastTransfusion ?? new Date(patientProfile.lastTransfusion);
  const nextTransfusionDate = addDays(baselineTransfusionDate, patientProfile.avgCycleDays);
  const daysRemaining = daysBetween(new Date(), nextTransfusionDate);

  const fallbackHb = hemoglobin ?? patientProfile.currentHb;
  const fallbackPlatelets = platelets ?? patientProfile.platelets;
  const fallbackFerritin = ferritin ?? patientProfile.ferritin;
  const riskScore = computeRiskScore(fallbackHb, fallbackPlatelets, fallbackFerritin);
  const riskLevel = getRiskLevel(riskScore);
  const recommendedUnits = fallbackHb < 9 ? 2 : 1;
  const notes = [
    hemoglobin === null ? 'Hb value was not detected. Verify the lab report manually.' : `Hb extracted at ${fallbackHb.toFixed(1)} g/dL.`,
    platelets === null ? 'Platelet value was not detected. Review the source scan.' : `Platelets detected at ${extractLabDisplayValue(platelets)}.`,
    ferritin === null ? 'Ferritin value was not detected. Manual confirmation recommended.' : `Ferritin detected at ${extractLabDisplayValue(ferritin)} ng/mL.`,
  ];

  return {
    fileName,
    sourceType,
    pagesScanned,
    extractedAt: new Date().toISOString(),
    rawText: text,
    hemoglobin,
    platelets,
    ferritin,
    lastTransfusionDate: lastTransfusion ? lastTransfusion.toISOString() : null,
    nextTransfusionDate: nextTransfusionDate.toISOString(),
    daysRemaining,
    riskLevel,
    recommendedUnits,
    notes,
  };
}

export function buildSummaryDownload(summary: OcrSummary) {
  return [
    'ThalAI Connect OCR Clinical Summary',
    '===================================',
    `Source file: ${summary.fileName}`,
    `Source type: ${summary.sourceType}`,
    `Pages scanned: ${summary.pagesScanned}`,
    `Extracted at: ${summary.extractedAt}`,
    `Hemoglobin: ${summary.hemoglobin ?? 'Not found'}`,
    `Platelets: ${summary.platelets ?? 'Not found'}`,
    `Ferritin: ${summary.ferritin ?? 'Not found'}`,
    `Last transfusion date: ${summary.lastTransfusionDate ?? 'Not found'}`,
    `Next transfusion date: ${summary.nextTransfusionDate}`,
    `Days remaining: ${summary.daysRemaining}`,
    `Risk level: ${summary.riskLevel}`,
    `Recommended units: ${summary.recommendedUnits}`,
    '',
    'Notes:',
    ...summary.notes.map((note) => `- ${note}`),
    '',
    'Raw OCR text:',
    summary.rawText,
  ].join('\n');
}

export async function renderPdfPagesForOcr(file: File, pageLimit = 2) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // Served locally from /public (copied from the pinned pdfjs-dist) — no runtime
  // CDN dependency / supply-chain risk, and it works under a strict CSP.
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  const data = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data });
  const pdf = await loadingTask.promise;
  const pagesToRead = Math.min(pageLimit, pdf.numPages);
  const images: string[] = [];

  for (let pageIndex = 1; pageIndex <= pagesToRead; pageIndex += 1) {
    const page = await pdf.getPage(pageIndex);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) {
      continue;
    }

    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    images.push(canvas.toDataURL('image/png'));
  }

  return images;
}
