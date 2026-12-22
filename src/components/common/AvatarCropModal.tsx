import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Move, X, ZoomIn, ZoomOut } from 'lucide-react';

interface AvatarCropModalProps {
  file: File | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (croppedFile: File, previewUrl: string) => void;
}

const VIEW_SIZE = 280;
const OUTPUT_SIZE = 512;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3.5;

export function AvatarCropModal({
  file,
  busy = false,
  onCancel,
  onConfirm,
}: AvatarCropModalProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [exporting, setExporting] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchDistRef = useRef<number | null>(null);

  useEffect(() => {
    if (!file) {
      setImageSrc(null);
      setNaturalSize(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImageSrc(url);
    setNaturalSize(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    pointersRef.current.clear();
    lastPinchDistRef.current = null;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  if (!file || !imageSrc) return null;

  const baseScale = naturalSize
    ? Math.max(VIEW_SIZE / naturalSize.w, VIEW_SIZE / naturalSize.h)
    : 1;
  const drawW = (naturalSize?.w ?? VIEW_SIZE) * baseScale * zoom;
  const drawH = (naturalSize?.h ?? VIEW_SIZE) * baseScale * zoom;

  const clampOffset = (nextX: number, nextY: number, targetZoom: number) => {
    if (!naturalSize) return { x: 0, y: 0 };
    const nextW = naturalSize.w * baseScale * targetZoom;
    const nextH = naturalSize.h * baseScale * targetZoom;
    const maxX = Math.max(0, (nextW - VIEW_SIZE) / 2);
    const maxY = Math.max(0, (nextH - VIEW_SIZE) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, nextX)),
      y: Math.min(maxY, Math.max(-maxY, nextY)),
    };
  };

  const updateZoom = (rawNext: number) => {
    const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(rawNext.toFixed(2))));
    setZoom(nextZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const [p1, p2] = [...pointersRef.current.values()];
      lastPinchDistRef.current = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prevPt = pointersRef.current.get(e.pointerId);
    if (!prevPt) return;

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      const dx = e.clientX - prevPt.x;
      const dy = e.clientY - prevPt.y;
      setOffset((prev) => clampOffset(prev.x + dx, prev.y + dy, zoom));
    } else if (pointersRef.current.size >= 2) {
      const [p1, p2] = [...pointersRef.current.values()];
      const nextDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (lastPinchDistRef.current && lastPinchDistRef.current > 0) {
        const factor = nextDist / lastPinchDistRef.current;
        updateZoom(zoom * factor);
      }
      lastPinchDistRef.current = nextDist;
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      lastPinchDistRef.current = null;
    }
  };

  const imgLeft = (VIEW_SIZE - drawW) / 2 + offset.x;
  const imgTop = (VIEW_SIZE - drawH) / 2 + offset.y;

  const handleSave = () => {
    const imgEl = imgRef.current;
    if (!imgEl || !naturalSize || exporting || busy) return;
    setExporting(true);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setExporting(false);
        return;
      }

      const ratio = OUTPUT_SIZE / VIEW_SIZE;
      ctx.drawImage(imgEl, imgLeft * ratio, imgTop * ratio, drawW * ratio, drawH * ratio);

      const finishWithBlob = (blob: Blob | null) => {
        if (!blob) {
          setExporting(false);
          return;
        }
        const ext = blob.type === 'image/png' ? 'png' : 'webp';
        const croppedFile = new File([blob], `avatar_${Date.now()}.${ext}`, { type: blob.type });
        const previewUrl = canvas.toDataURL(blob.type, 0.9);
        setExporting(false);
        onConfirm(croppedFile, previewUrl);
      };

      canvas.toBlob(
        (blob) => {
          if (blob) {
            finishWithBlob(blob);
          } else {
            canvas.toBlob(finishWithBlob, 'image/png', 0.92);
          }
        },
        'image/webp',
        0.9
      );
    } catch {
      setExporting(false);
    }
  };

  const isBusy = busy || exporting;

  return (
    <div
      onClick={() => {
        if (!isBusy) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Adjust profile photo"
        onClick={(e) => e.stopPropagation()}
        className="uni-card w-full max-w-sm space-y-4 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Adjust Profile Photo
            </h3>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <Move className="h-3 w-3" />
              <span>Hold & drag to position, zoom in/out to fit</span>
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            aria-label="Cancel"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive Drag + Zoom Crop Viewport */}
        <div className="flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onWheel={(e) => {
              e.preventDefault();
              updateZoom(zoom - e.deltaY * 0.002);
            }}
            style={{ width: VIEW_SIZE, height: VIEW_SIZE }}
            className="relative cursor-grab touch-none select-none overflow-hidden rounded-2xl border-2 border-teal-500/70 bg-black active:cursor-grabbing"
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                const target = e.currentTarget;
                if (target.naturalWidth > 0 && target.naturalHeight > 0) {
                  setNaturalSize({ w: target.naturalWidth, h: target.naturalHeight });
                }
              }}
              style={{
                width: drawW,
                height: drawH,
                maxWidth: 'none',
                maxHeight: 'none',
                transform: `translate3d(${imgLeft}px, ${imgTop}px, 0)`,
              }}
              className="pointer-events-none block select-none"
            />
            {/* Circular guide matching chat/profile avatar framing */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 rounded-full border border-white/55 shadow-[0_0_0_9999px_rgba(0,0,0,0.32)]"
            />
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-2.5 px-1">
          <button
            type="button"
            disabled={isBusy || zoom <= MIN_ZOOM}
            onClick={() => updateZoom(zoom - 0.2)}
            aria-label="Zoom out"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-700 disabled:opacity-40 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.05}
            value={zoom}
            disabled={isBusy}
            onChange={(e) => updateZoom(Number(e.target.value))}
            aria-label="Zoom level"
            className="h-1.5 flex-1 cursor-pointer accent-teal-600"
          />
          <button
            type="button"
            disabled={isBusy || zoom >= MAX_ZOOM}
            onClick={() => updateZoom(zoom + 0.2)}
            aria-label="Zoom in"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-700 disabled:opacity-40 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-right text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {zoom.toFixed(1)}x
          </span>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="uni-btn-secondary justify-center text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isBusy || !naturalSize}
            onClick={handleSave}
            className="uni-btn-primary justify-center text-xs"
          >
            {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            <span>Save Photo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
