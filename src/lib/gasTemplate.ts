import gasSetupSource from '../../google-apps-script/webapp/Setup.gs?raw';
import gasControllerSource from '../../google-apps-script/webapp/Code.gs?raw';
import gasIndexSource from '../../google-apps-script/webapp/Index.html?raw';
import gasStylesSource from '../../google-apps-script/webapp/Stylesheet.html?raw';
import gasScriptSource from '../../google-apps-script/webapp/JavaScript.html?raw';

export const GAS_BACKEND_CODE: string = gasControllerSource;

export interface GasBundleFile {
  id: string;
  fileName: string;
  gasName: string;
  gasType: 'Script (.gs)' | 'HTML (.html)';
  title: string;
  description: string;
  code: string;
}

export const GAS_WEBAPP_FILES: GasBundleFile[] = [
  {
    id: 'setup',
    fileName: 'Setup.gs',
    gasName: 'Setup',
    gasType: 'Script (.gs)',
    title: '1. Setup Instalasi Database',
    description: 'Membuat otomatis 11 tab Google Sheets berwarna + menu cepat + data contoh DEPO.',
    code: gasSetupSource,
  },
  {
    id: 'code',
    fileName: 'Code.gs',
    gasName: 'Code',
    gasType: 'Script (.gs)',
    title: '2. Backend & API Controller',
    description: 'Melayani Web App HTML (doGet), endpoint JSON API (ping/pull/syncAll), serta CRUD google.script.run.',
    code: gasControllerSource,
  },
  {
    id: 'index',
    fileName: 'Index.html',
    gasName: 'Index',
    gasType: 'HTML (.html)',
    title: '3. Kerangka Utama Web App',
    description: 'Struktur sidebar, header, modal aset (kamera/foto), modal +Jadwalkan, detail penyusutan, dan area cetak.',
    code: gasIndexSource,
  },
  {
    id: 'styles',
    fileName: 'Stylesheet.html',
    gasName: 'Stylesheet',
    gasType: 'HTML (.html)',
    title: '4. Styling & Thermal Print CSS',
    description: 'Desain modern biru indigo #3730A3, responsif HP/desktop, serta @media print stiker thermal 50mm x 30mm.',
    code: gasStylesSource,
  },
  {
    id: 'script',
    fileName: 'JavaScript.html',
    gasName: 'JavaScript',
    gasType: 'HTML (.html)',
    title: '5. Frontend State & Interaksi',
    description: 'Logika client-side, kompresi foto kamera, kalkulasi penyusutan garis lurus, QR code, dan cetak thermal.',
    code: gasScriptSource,
  },
];

export interface GasSyncPayload {
  Depo: Record<string, unknown>[];
  Aset: Record<string, unknown>[];
  Peminjaman: Record<string, unknown>[];
  Perawatan: Record<string, unknown>[];
  Mutasi: Record<string, unknown>[];
  Opname: Record<string, unknown>[];
  Kerusakan: Record<string, unknown>[];
  Kehilangan: Record<string, unknown>[];
  Penghapusan: Record<string, unknown>[];
  Aktivitas: Record<string, unknown>[];
  Pengaturan: Record<string, unknown>[];
}

export interface GasPingResult {
  ok: boolean;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  sheets?: string[];
  error?: string;
}

export async function testGasConnection(webAppUrl: string): Promise<GasPingResult> {
  const cleanUrl = webAppUrl.trim();
  if (!cleanUrl.startsWith('https://script.google.com/')) {
    return {
      ok: false,
      error: 'URL harus diawali https://script.google.com/ (Web App GAS).',
    };
  }
  const sep = cleanUrl.includes('?') ? '&' : '?';
  const res = await fetch(`${cleanUrl}${sep}action=ping`, { method: 'GET' });
  const json = (await res.json()) as GasPingResult;
  return json;
}

export async function pushToGoogleSheets(
  webAppUrl: string,
  data: GasSyncPayload,
): Promise<{ ok: boolean; message?: string; spreadsheetUrl?: string; error?: string }> {
  const cleanUrl = webAppUrl.trim();
  if (!cleanUrl.startsWith('https://script.google.com/')) {
    return {
      ok: false,
      error: 'Masukkan URL Web App Google Apps Script yang valid terlebih dahulu.',
    };
  }
  // Content-Type text/plain avoids CORS preflight issues on GAS Web Apps
  const res = await fetch(cleanUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'syncAll', data }),
  });
  return (await res.json()) as {
    ok: boolean;
    message?: string;
    spreadsheetUrl?: string;
    error?: string;
  };
}

export function downloadTextFile(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadGasFile(): void {
  downloadTextFile('Code.gs', GAS_BACKEND_CODE);
}
