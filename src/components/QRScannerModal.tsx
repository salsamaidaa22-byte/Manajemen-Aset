import { useEffect, useMemo, useRef, useState } from 'react';
import { QrCode, Search, X } from 'lucide-react';
import type { Asset, Depot } from '../types';

interface QRScannerModalProps {
  open: boolean;
  assets: Asset[];
  depots: Depot[];
  onClose: () => void;
  onSelectAsset: (asset: Asset) => void;
}

function extractAssetCode(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.toUpperCase().startsWith('DEPOASET|')) {
    const parts = trimmed.split('|');
    return (parts[1] || '').trim().toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function QRScannerModal({
  open,
  assets,
  depots,
  onClose,
  onSelectAsset,
}: QRScannerModalProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setInput('');
      setError('');
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  const depotMap = useMemo(() => new Map(depots.map((d) => [d.id, d])), [depots]);

  const suggestions = useMemo(() => {
    const q = extractAssetCode(input).toLowerCase();
    if (!q) return assets.slice(0, 6);
    return assets
      .filter(
        (a) =>
          a.assetCode.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.serialOrPlate.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [assets, input]);

  if (!open) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const code = extractAssetCode(input);
    if (!code) return;
    const match = assets.find(
      (a) =>
        a.assetCode.toUpperCase() === code ||
        a.serialOrPlate.toUpperCase() === code,
    );
    if (match) {
      onSelectAsset(match);
      onClose();
      return;
    }
    if (suggestions.length === 1) {
      onSelectAsset(suggestions[0]);
      onClose();
      return;
    }
    setError(`Kode "${code}" tidak ditemukan di daftar inventaris 8 depo.`);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#0E4D57]" />
            <h3 className="text-sm font-semibold text-slate-900">Pindai / Cari Kode QR Aset</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-500 leading-relaxed">
            Arahkan scanner QR/barcode USB/Bluetooth ke kolom ini, atau ketik kode aset (contoh:{' '}
            <span className="font-mono text-slate-700">AST-AC-001</span>) untuk langsung membuka detail.
          </p>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setError('');
              }}
              placeholder="DEPOASET|AST-AC-001|... atau ketik kode"
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#0E4D57]/25 focus:border-[#0E4D57]"
            />
          </div>

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[240px] overflow-y-auto">
            {suggestions.length === 0 ? (
              <p className="p-4 text-xs text-slate-500 text-center">Tidak ada aset yang cocok.</p>
            ) : (
              suggestions.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    onSelectAsset(a);
                    onClose();
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-[#E6F0F2]/50 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{a.name}</p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      {a.assetCode} · {depotMap.get(a.depotId)?.city || a.depotId}
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-[#0E4D57] shrink-0">Buka</span>
                </button>
              ))
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-[#0E4D57] hover:bg-[#0A3A42] rounded-lg cursor-pointer"
            >
              Cari & Buka Aset
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
