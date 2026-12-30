import { Box, CheckCircle2, FileSpreadsheet, QrCode, Smartphone } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  onSignIn: () => void;
  loading: boolean;
  error: string | null;
}

export function AuthGate({ onSignIn, loading, error }: AuthGateProps) {
  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F4F6F8]">
      {/* Left Deep-Teal Brand Panel (matches reference video) */}
      <div className="relative lg:col-span-6 bg-[#0E4D57] text-white p-8 sm:p-12 lg:p-14 flex flex-col justify-between overflow-hidden">
        <div
          className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-white/[0.04] pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute top-16 -left-16 w-48 h-48 rounded-full bg-white/[0.03] pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <Box className="w-4 h-4 text-white" />
          </div>
          <span className="text-base font-semibold tracking-tight">Inventaris.Aset</span>
        </div>

        <div className="relative my-12 lg:my-0 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#F59E0B] text-slate-950 font-mono text-xs font-semibold mb-5">
            AST-0001
          </div>
          <h1
            className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight text-white mb-4"
            style={{ textWrap: 'balance' }}
          >
            Catat, lacak, dan rawat semua aset di satu tempat.
          </h1>
          <p className="text-sm text-teal-100/85 leading-relaxed mb-8">
            Lokasi 8 depo, kondisi, peminjaman, perawatan, opname, mutasi stok antar depo, kerusakan, hingga penghapusan tercatat rapi. Setiap aset punya kode dan label QR sendiri.
          </p>

          <div className="grid grid-cols-2 gap-3 text-xs text-teal-100/90">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span>Integrasi Google Sheets & GAS</span>
            </div>
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span>PWA siap pasang di HP/Desktop</span>
            </div>
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span>Label QR massal siap cetak</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span>8 Depo terhubung real-time</span>
            </div>
          </div>
        </div>

        <p className="relative text-xs text-teal-200/70">
          Data tersimpan di Cloud Firestore & dapat disinkronkan ke Google Sheets
        </p>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12 bg-[#F4F6F8]">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 sm:p-9 shadow-xs">
          <div className="flex items-start justify-between gap-3 mb-6">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Masuk</h2>
              <p className="text-xs text-slate-500 mt-1">DepoAset · Sistem Inventaris 8 Depo</p>
            </div>
            <PWAInstallButton compact />
          </div>

          <div className="mb-6 p-3.5 rounded-lg bg-[#E6F0F2] text-xs text-[#0E4D57] leading-relaxed">
            Gunakan akun Google Anda untuk mengakses dashboard, data aset AC/Kendaraan/Elektronik, peminjaman, opname, serta transfer antar 8 depo.
          </div>

          {error && (
            <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={onSignIn}
            disabled={loading}
            className="w-full h-11 px-4 rounded-lg bg-[#0E4D57] hover:bg-[#0A3A42] disabled:opacity-60 text-white text-sm font-medium transition-colors flex items-center justify-center gap-3 cursor-pointer whitespace-nowrap"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1H12v2.98h5.36c-.23 1.24-.93 2.3-1.99 3.01v2.5h3.22c1.89-1.74 2.98-4.3 2.98-7.35 0-.69-.06-1.15-.22-1.14Z"
              />
              <path
                fill="currentColor"
                d="M12 22c2.7 0 4.96-.9 6.61-2.41l-3.22-2.5c-.9.6-2.04.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.06v2.58C4.7 19.77 8.09 22 12 22Z"
              />
              <path
                fill="currentColor"
                d="M6.39 13.92A5.99 5.99 0 0 1 6.08 12c0-.66.11-1.31.31-1.92V7.5H3.06A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.06 4.5l3.33-2.58Z"
              />
              <path
                fill="currentColor"
                d="M12 5.95c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.96 14.69 2 12 2 8.09 2 4.7 4.23 3.06 7.5l3.33 2.58C7.18 7.71 9.39 5.95 12 5.95Z"
              />
            </svg>
            {loading ? 'Menghubungkan...' : 'Masuk dengan Google'}
          </button>

          <p className="text-[11px] text-slate-400 mt-6 leading-relaxed">
            Setelah masuk, Anda dapat membuka menu <strong>Sheets &amp; GAS</strong> untuk menyalin kode backend Google Apps Script (Code.gs) dan menghubungkan database Spreadsheet.
          </p>
        </div>
      </div>
    </div>
  );
}
