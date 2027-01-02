import type { AssetAction, AssetCondition } from '../types';

export interface QRLabelFields {
  category: boolean;
  location: boolean;
  brand: boolean;
  model: boolean;
  serial: boolean;
  price: boolean;
  condition: boolean;
  pic: boolean;
  purchaseDate: boolean;
  warrantyUntil: boolean;
}

export interface AssetMetaExtra {
  usefulLifeYears: number;
  salvageValue: number;
  picName: string;
  warrantyUntil: string;
  photoDataUrl?: string;
  action?: AssetAction;
}

export interface LoanRecord {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  depotId: string;
  borrowerName: string;
  contact: string;
  borrowDate: string;
  dueDate: string;
  returnDate: string;
  returnCondition: '' | 'Baik' | 'Rusak Ringan' | 'Rusak Berat';
  status: 'Dipinjam' | 'Dikembalikan';
  notes: string;
}

export interface OpnameItemResult {
  assetId: string;
  assetCode: string;
  assetName: string;
  depotId: string;
  result: 'Ada' | 'Tidak ada';
  condition?: AssetCondition;
}

export interface OpnameSession {
  id: string;
  sessionDate: string;
  auditorName: string;
  depotFilter: string;
  totalChecked: number;
  foundCount: number;
  missingCount: number;
  notes: string;
  items: OpnameItemResult[];
}

export interface DamageReport {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  depotId: string;
  severity: 'Rusak Ringan' | 'Rusak Berat';
  reportDate: string;
  reporter: string;
  description: string;
  status: 'Perlu ditangani' | 'Dalam perbaikan' | 'Sudah diperbaiki';
  resolutionNotes: string;
}

export interface LossReport {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  depotId: string;
  reportDate: string;
  source: 'Dari opname' | 'Laporan manual';
  lastLocation: string;
  status: 'Sedang ditangani' | 'Pencarian' | 'Ditemukan kembali' | 'Dihapuskan';
  investigationNotes: string;
  foundDate: string;
}

export interface DisposalRequest {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  depotId: string;
  requestDate: string;
  reason: string;
  bookValueAtRequest: number;
  status: 'Menunggu persetujuan' | 'Disetujui' | 'Ditolak';
  decisionNote: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  module: string;
  detail: string;
}

export interface AppSettings {
  orgName: string;
  assetCodePrefix: string;
  defaultUsefulLifeYears: number;
  warrantyReminderDays: number;
  maintenanceReminderDays: number;
  gasWebAppUrl: string;
  spreadsheetUrl: string;
  lastSyncedAt: string;
  qrFields: QRLabelFields;
}

export const DEFAULT_SETTINGS: AppSettings = {
  orgName: '',
  assetCodePrefix: 'AST',
  defaultUsefulLifeYears: 5,
  warrantyReminderDays: 30,
  maintenanceReminderDays: 7,
  gasWebAppUrl: '',
  spreadsheetUrl: '',
  lastSyncedAt: '',
  qrFields: {
    category: true,
    location: true,
    brand: false,
    model: false,
    serial: true,
    price: false,
    condition: true,
    pic: false,
    purchaseDate: false,
    warrantyUntil: false,
  },
};

export interface DepreciationInfo {
  purchaseValue: number;
  salvageValue: number;
  usefulLifeYears: number;
  elapsedMonths: number;
  totalMonths: number;
  monthlyDepreciation: number;
  accumulatedDepreciation: number;
  bookValue: number;
  percentRemaining: number;
}

/**
 * Perhitungan nilai buku garis lurus (Straight-Line Depreciation)
 * seperti pada video referensi.
 */
export function calculateBookValue(
  purchaseValue: number,
  purchaseDate: string,
  usefulLifeYears = 5,
  salvageValue = 0,
): DepreciationInfo {
  const safeCost = Math.max(0, Number(purchaseValue) || 0);
  const safeYears = Math.max(1, Number(usefulLifeYears) || 5);
  const safeSalvage = Math.max(0, Math.min(safeCost, Number(salvageValue) || 0));
  const totalMonths = safeYears * 12;

  let elapsedMonths = 0;
  if (purchaseDate) {
    const start = new Date(`${purchaseDate}T00:00:00`);
    const now = new Date();
    if (!Number.isNaN(start.getTime())) {
      elapsedMonths = Math.max(
        0,
        (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()),
      );
    }
  }
  const cappedMonths = Math.min(totalMonths, elapsedMonths);
  const depreciableBase = Math.max(0, safeCost - safeSalvage);
  const monthlyDepreciation = depreciableBase / totalMonths;
  const accumulatedDepreciation = Math.min(depreciableBase, monthlyDepreciation * cappedMonths);
  const bookValue = Math.max(safeSalvage, Math.round(safeCost - accumulatedDepreciation));
  const percentRemaining = safeCost > 0 ? Math.round((bookValue / safeCost) * 100) : 0;

  return {
    purchaseValue: safeCost,
    salvageValue: safeSalvage,
    usefulLifeYears: safeYears,
    elapsedMonths: cappedMonths,
    totalMonths,
    monthlyDepreciation: Math.round(monthlyDepreciation),
    accumulatedDepreciation: Math.round(accumulatedDepreciation),
    bookValue,
    percentRemaining,
  };
}
