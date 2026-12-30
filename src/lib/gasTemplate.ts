import gasSource from '../../google-apps-script/Code.gs?raw';

export const GAS_BACKEND_CODE: string = gasSource;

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

export function downloadGasFile(): void {
  const blob = new Blob([GAS_BACKEND_CODE], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Code.gs';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
