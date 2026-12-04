export type HbPoint = {
  date: string;
  level: number;
  type: 'actual' | 'predicted';
};

export type DonorCandidate = {
  name: string;
  distanceKm?: number;
  compatibility?: number;
  availability: number;
  donationHistory: number;
  lastDonation: string;
  bloodGroup: string;
  city?: string;
};

export type RiskReason = {
  label: string;
  value: string;
  severity: 'high' | 'medium' | 'low';
};

export type OcrSummary = {
  fileName: string;
  sourceType: 'image' | 'pdf';
  pagesScanned: number;
  extractedAt: string;
  rawText: string;
  hemoglobin: number | null;
  platelets: number | null;
  ferritin: number | null;
  lastTransfusionDate: string | null;
  nextTransfusionDate: string;
  daysRemaining: number;
  riskLevel: 'HIGH' | 'MODERATE' | 'LOW';
  recommendedUnits: number;
  notes: string[];
};

export type ThalassaemiaScreen = {
  flagged: boolean;
  riskProbability: number;
  likelyType: string | null;
  likelyTypeProbability: number | null;
  recommendation: string;
  screeningThreshold: number;
  disclaimer: string;
};

export type MlPredictionResponse = {
  modelDriven: boolean;
  predictions: {
    anemiaBinary: string;
    anemiaBinaryProbability: number | null;
    anemiaType: string;
    anemiaTypeProbability: number | null;
    predictedHemoglobin: number;
    diagnosis: string;
    urgency: 'HIGH' | 'NORMAL';
    requiredUnits: number;
    expectedCycleDays: number;
    declineRate: number;
    thalassaemiaScreen?: ThalassaemiaScreen;
  };
};

// Editable clinical inputs for one patient. Seeded from sensible defaults, then
// overwritten by what the patient enters or what OCR extracts from their report.
// This replaces the previous hard-coded single-patient profile so every patient
// gets predictions from their OWN blood values.
export type PatientVitals = {
  age: number;
  gender: 'Male' | 'Female';
  hemoglobin: number;
  rbc: number;
  mcv: number;
  mch: number;
  mchc: number;
  rdw: number;
  platelets: number;
  ferritin: number;
  avgCycleDays: number;
};
