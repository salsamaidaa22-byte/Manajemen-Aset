import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import type {
  Asset,
  Depot,
  MaintenanceLog,
  Transfer,
  TransferRequestType,
  UserProfile,
} from '../types';
import type {
  ActivityLog,
  AssetMetaExtra,
  DamageReport,
  LoanRecord,
} from '../types/extended';
import { parseAssetCodeFromQr } from '../lib/format';
import { QRAssetBox, type QRAssetActionTab } from './QRAssetBox';

interface ScanViewProps {
  assets: Asset[];
  depots: Depot[];
  profile: UserProfile;
  assetMeta: Record<string, AssetMetaExtra>;
  defaultUsefulLifeYears: number;
  transfers: Transfer[];
  maintenanceLogs: MaintenanceLog[];
  damages: DamageReport[];
  loans: LoanRecord[];
  activities: ActivityLog[];
  initialAssetCode?: string | null;
  initialActionTab?: QRAssetActionTab;
  onClearInitialAssetCode?: () => void;
  onUpdateAsset: (
    assetId: string,
    payload: Omit<Asset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    extra: AssetMetaExtra,
  ) => Promise<void>;
  onCreateTransfer: (payload: {
    requestType: TransferRequestType;
    asset: Asset;
    quantity: number;
    toDepotId: string;
    reason: string;
  }) => Promise<void>;
  onApproveReject: (
    transfer: Transfer,
    decision: 'Disetujui' | 'Ditolak',
    note: string,
  ) => Promise<void>;
  onOpenOpname: (asset: Asset) => void;
}

export function ScanView({
  assets,
  depots,
  profile,
  assetMeta,
  defaultUsefulLifeYears,
  transfers,
  maintenanceLogs,
  damages,
  loans,
  activities,
  initialAssetCode = null,
  initialActionTab = 'overview',
  onClearInitialAssetCode,
  onUpdateAsset,
  onCreateTransfer,
  onApproveReject,
  onOpenOpname,
}: ScanViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [connecting, setConnecting] = useState<string | null>(null);
  const [scanError, setScanError] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [selectedTab, setSelectedTab] = useState<QRAssetActionTab>(initialActionTab);

  const depotMap = useMemo(() => new Map(depots.map((d) => [d.id, d])), [depots]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const handleDecodedPayload = useCallback(
    (rawValue: string) => {
      const code = parseAssetCodeFromQr(rawValue);
      if (!code) return;
      stopCamera();
      setScanError('');
      setConnecting(code);

      // Update URL cleanly to reflect the scanned QR link without reloading
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('qr', code);
        window.history.replaceState({}, '', nextUrl.toString());
      } catch {
        // Ignore history restrictions in sandboxed iframes
      }

      const found = assets.find(
        (a) =>
          a.assetCode.toUpperCase() === code ||
          a.serialOrPlate.toUpperCase() === code,
      );

      window.setTimeout(() => {
        setConnecting(null);
        if (found) {
          setSelectedTab('overview');
          setSelectedAsset(found);
        } else {
          setScanError(`Kode QR "${code}" terdeteksi, tetapi belum ditemukan di Data Aset.`);
        }
      }, 450);
    },
    [assets, stopCamera],
  );

  // Open preset asset from URL (?qr=...)
  useEffect(() => {
    if (!initialAssetCode) return;
    const code = parseAssetCodeFromQr(initialAssetCode);
    const found = assets.find(
      (a) =>
        a.assetCode.toUpperCase() === code ||
        a.serialOrPlate.toUpperCase() === code,
    );
    if (found) {
      setSelectedTab(initialActionTab);
      setSelectedAsset(found);
      onClearInitialAssetCode?.();
    }
  }, [initialAssetCode, initialActionTab, assets, onClearInitialAssetCode]);

  // Keep selectedAsset synced with latest Firestore data after updates/mutations
  useEffect(() => {
    if (!selectedAsset) return;
    const updated = assets.find((a) => a.id === selectedAsset.id);
    if (updated && updated !== selectedAsset) {
      setSelectedAsset(updated);
    }
  }, [assets, selectedAsset]);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      stopCamera();
      setCameraError('');
      setScanError('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Browser atau perangkat ini tidak mendukung akses kamera langsung. Gunakan tombol Upload Foto QR atau pencarian manual.',
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);

        const scanLoop = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || !streamRef.current) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            if (w > 0 && h > 0) {
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const qr = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
                if (qr && qr.data) {
                  handleDecodedPayload(qr.data);
                  return;
                }
              }
            }
          }
          rafRef.current = window.requestAnimationFrame(scanLoop);
        };
        rafRef.current = window.requestAnimationFrame(scanLoop);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (/Permission|NotAllowed/i.test(msg)) {
          setCameraError(
            'Izin kamera ditolak oleh browser. Aktifkan izin kamera pada pengaturan browser, atau gunakan tombol Upload Foto QR di bawah.',
          );
        } else {
          setCameraError(
            'Tidak dapat membuka kamera perangkat. Pastikan tidak sedang dipakai aplikasi lain, atau gunakan Upload Foto QR.',
          );
        }
      }
    },
    [facingMode, handleDecodedPayload, stopCamera],
  );

  // Stop camera on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  function handleUploadImage(file: File | undefined) {
    if (!file) return;
    setScanError('');
    const reader = new FileReader();
    reader.onload = (ev) => {
      const src = ev.target?.result;
      if (typeof src !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const qr = jsQR(imageData.data, img.width, img.height);
        if (qr && qr.data) {
          handleDecodedPayload(qr.data);
        } else {
          setScanError('QR Code tidak terdeteksi di gambar tersebut. Pastikan foto QR jelas dan tidak buram.');
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  }

  const suggestions = useMemo(() => {
    const q = parseAssetCodeFromQr(manualInput).toLowerCase();
    if (!q) return assets.slice(0, 6);
    return assets
      .filter(
        (a) =>
          a.assetCode.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.serialOrPlate.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [assets, manualInput]);

  if (connecting) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-md mx-auto mt-6">
        <Loader2 className="w-8 h-8 text-[#3730A3] animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-900">
          Menghubungkan ke link web aset...
        </p>
        <p className="text-xs font-mono text-[#3730A3] mt-1">
          {connecting}
        </p>
      </div>
    );
  }

  if (selectedAsset) {
    return (
      <div className="py-2">
        <QRAssetBox
          key={selectedAsset.id}
          asset={selectedAsset}
          depots={depots}
          profile={profile}
          meta={assetMeta[selectedAsset.id]}
          defaultUsefulLifeYears={defaultUsefulLifeYears}
          transfers={transfers}
          maintenanceLogs={maintenanceLogs}
          damages={damages}
          loans={loans}
          activities={activities}
          initialTab={selectedTab}
          onScanAnother={() => {
            setSelectedAsset(null);
            setScanError('');
            try {
              const nextUrl = new URL(window.location.href);
              nextUrl.searchParams.delete('qr');
              nextUrl.searchParams.delete('action');
              window.history.replaceState({}, '', nextUrl.toString());
            } catch {
              // Ignore
            }
          }}
          onUpdateAsset={onUpdateAsset}
          onCreateTransfer={onCreateTransfer}
          onApproveReject={onApproveReject}
          onOpenOpname={onOpenOpname}
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 max-w-5xl mx-auto">
      {/* Hidden canvas for QR decoding */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Camera Scanner Card */}
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#3730A3]" />
            <h2 className="text-sm font-semibold text-slate-900">Kamera Scan QR Code</h2>
          </div>
          {cameraActive && (
            <button
              type="button"
              onClick={() => {
                const nextMode = facingMode === 'environment' ? 'user' : 'environment';
                setFacingMode(nextMode);
                void startCamera(nextMode);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Ganti Kamera
            </button>
          )}
        </div>

        <div className="p-5 space-y-4">
          <div className="relative aspect-[4/3] bg-slate-950 rounded-xl overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />
            {cameraActive ? (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-52 h-52 sm:w-60 sm:h-60 border-2 border-[#F59E0B] rounded-2xl shadow-[0_0_0_999px_rgba(0,0,0,0.42)] relative">
                  <span className="absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium text-white/90 bg-slate-900/70 px-3 py-1 rounded-full">
                    Arahkan QR ke dalam kotak
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-center px-6 py-8">
                <div className="w-14 h-14 rounded-2xl bg-white/10 text-indigo-300 flex items-center justify-center mx-auto mb-3">
                  <QrCode className="w-7 h-7" />
                </div>
                <p className="text-sm font-medium text-white">Kamera belum aktif</p>
                <p className="text-xs text-slate-300 mt-1 max-w-xs mx-auto leading-relaxed">
                  Klik tombol di bawah untuk mengaktifkan kamera HP, tablet, atau laptop dan mendeteksi QR code aset.
                </p>
              </div>
            )}
          </div>

          {cameraError && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
              {cameraError}
            </div>
          )}

          {scanError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
              {scanError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {cameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-xl cursor-pointer"
              >
                <CameraOff className="w-4 h-4" />
                Matikan Kamera
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] rounded-xl cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Buka Kamera & Scan QR
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#3730A3]" />
              Upload Foto QR
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handleUploadImage(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </section>

      {/* Manual Code / USB Scanner Fallback */}
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Cari Kode / Scanner USB</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tempel link QR, nomor aset, atau pilih aset untuk membuka box QR.
          </p>
        </div>

        <div className="p-5 space-y-3 flex-1 flex flex-col">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleDecodedPayload(manualInput);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualInput}
                onChange={(e) => {
                  setManualInput(e.target.value);
                  setScanError('');
                }}
                placeholder="Nomor aset / plat / link QR..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#3730A3]/25 focus:border-[#3730A3]"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] rounded-lg cursor-pointer shrink-0"
            >
              Buka
            </button>
          </form>

          <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 flex-1 max-h-[360px] overflow-y-auto">
            {suggestions.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                Tidak ada aset yang cocok.
              </p>
            ) : (
              suggestions.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => handleDecodedPayload(a.assetCode)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-[#E0E7FF]/50 transition-colors cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {a.name}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 truncate">
                      {a.assetCode} · {depotMap.get(a.depotId)?.name || a.depotId}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#3730A3] shrink-0">
                    Buka
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
