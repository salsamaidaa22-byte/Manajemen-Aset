import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { captureVideoFrame, compressImageFile } from '../lib/imageUtils';

interface AssetPhotoCaptureProps {
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  fallbackImage?: string;
  compact?: boolean;
  label?: string;
}

export function AssetPhotoCapture({
  value,
  onChange,
  fallbackImage,
  compact = false,
  label = 'Foto Aset',
}: AssetPhotoCaptureProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const dataUrl = await compressImageFile(file);
      onChange(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setBusy(false);
    }
  }

  function handleOpenCamera() {
    setError('');
    if (typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') {
      setCameraOpen(true);
    } else {
      cameraInputRef.current?.click();
    }
  }

  const displaySrc = value || fallbackImage;

  return (
    <div className="space-y-2">
      {!compact && (
        <label className="block text-xs font-medium text-slate-700">{label}</label>
      )}

      <div className={compact ? 'space-y-2' : 'flex flex-col sm:flex-row items-start gap-4'}>
        {!compact && (
          <div className="w-full sm:w-32 h-24 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
            {displaySrc ? (
              <img
                src={displaySrc}
                alt="Pratinjau aset"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Camera className="w-6 h-6 text-slate-300" />
            )}
          </div>
        )}

        <div className="flex-1 space-y-2 w-full">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleOpenCamera}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#3730A3] hover:bg-[#312E81] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              {value ? 'Foto ulang' : 'Ambil foto'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {busy ? 'Memproses...' : 'Unggah gambar'}
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange(undefined)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus
              </button>
            )}
          </div>
          {!compact && (
            <p className="text-[11px] text-slate-500">
              Gambar otomatis diperkecil agar cepat dibuka dan ringan di perangkat.
            </p>
          )}
          {error && <p className="text-[11px] text-red-700">{error}</p>}
        </div>
      </div>

      {/* Hidden inputs for file gallery & native mobile camera */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
      />

      {cameraOpen && (
        <LiveCameraModal
          onClose={() => setCameraOpen(false)}
          onCapture={(dataUrl) => {
            onChange(dataUrl);
            setCameraOpen(false);
          }}
          onFallbackToFile={() => {
            setCameraOpen(false);
            cameraInputRef.current?.click();
          }}
        />
      )}
    </div>
  );
}

function LiveCameraModal({
  onClose,
  onCapture,
  onFallbackToFile,
}: {
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
  onFallbackToFile: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [ready, setReady] = useState(false);
  const [camError, setCamError] = useState('');

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    setReady(false);
    setCamError('');

    async function start() {
      stopStream();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setReady(true);
      } catch {
        if (active) {
          setCamError(
            'Akses kamera tidak tersedia atau ditolak. Anda tetap bisa mengambil/memilih gambar lewat kamera HP atau galeri.',
          );
        }
      }
    }

    void start();
    return () => {
      active = false;
      stopStream();
    };
  }, [facingMode, stopStream]);

  function handleSnap() {
    if (!videoRef.current) return;
    try {
      const dataUrl = captureVideoFrame(videoRef.current);
      stopStream();
      onCapture(dataUrl);
    } catch (err) {
      setCamError(err instanceof Error ? err.message : 'Gagal mengambil foto.');
    }
  }

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/75 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#3730A3]" />
            <h4 className="text-sm font-semibold text-slate-900">Ambil Foto Aset</h4>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Tutup kamera"
            className="p-1 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-950 aspect-[4/3] w-full relative flex items-center justify-center overflow-hidden">
          {camError ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-xs text-slate-200 leading-relaxed">{camError}</p>
              <button
                type="button"
                onClick={onFallbackToFile}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-950 bg-[#F59E0B] hover:bg-amber-400 rounded-lg cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Pilih / Buka Kamera HP
              </button>
            </div>
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <div className="p-4 flex items-center justify-between gap-2 bg-white">
          <button
            type="button"
            disabled={Boolean(camError)}
            onClick={() =>
              setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Balik kamera
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopStream();
                onClose();
              }}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!ready || Boolean(camError)}
              onClick={handleSnap}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Jepret Foto
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
