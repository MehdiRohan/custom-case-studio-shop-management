import { useRef } from 'react';
import { resolveAssetUrl } from '../../api/client.js';

const FONT_CLASS_MAP = {
  sans: 'font-sans',
  serif: 'font-serif',
  mono: 'font-mono',
};

const FILTER_CSS_MAP = {
  none: 'none',
  grayscale: 'grayscale(100%)',
  warm: 'sepia(35%) saturate(135%)',
  vivid: 'contrast(112%) saturate(135%)',
};

const SIZE_DIMENSIONS = {
  sm: { width: 132, height: 268 },
  md: { width: 196, height: 398 },
  lg: { width: 256, height: 520 },
  xl: { width: 290, height: 590 },
};

function CameraIsland({ layout = 'standard' }) {
  const normalized = String(layout || 'standard').toLowerCase();

  if (normalized.includes('horizontal-pill')) {
    return (
      <div className="absolute left-3 right-3 top-6 z-20 flex h-9 items-center justify-between rounded-full border border-white/25 bg-slate-900/90 px-3 shadow-md">
        <div className="flex items-center gap-2">
          <span className="h-4 w-4 rounded-full bg-slate-700 ring-2 ring-slate-500/60" />
          <span className="h-4 w-4 rounded-full bg-slate-700 ring-2 ring-slate-500/60" />
          <span className="h-3.5 w-3.5 rounded-full bg-slate-700 ring-1 ring-slate-500/60" />
        </div>
        <span className="h-2 w-2 rounded-full bg-amber-200/80" />
      </div>
    );
  }

  if (normalized.includes('circular')) {
    return (
      <div className="absolute left-1/2 top-5 z-20 flex h-20 w-20 -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-full border border-white/25 bg-slate-900/90 p-3 shadow-lg">
        <span className="h-5 w-5 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
        <span className="h-5 w-5 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
        <span className="h-4 w-4 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-200/80" />
      </div>
    );
  }

  if (normalized.includes('vertical-quad') || normalized.includes('vertical-triple')) {
    return (
      <div className="absolute left-3.5 top-3.5 z-20 flex flex-col gap-1.5 rounded-2xl border border-white/20 bg-slate-900/85 p-1.5 shadow-md">
        <span className="h-5 w-5 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
        <span className="h-5 w-5 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
        <span className="h-5 w-5 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
      </div>
    );
  }

  if (normalized.includes('dual')) {
    return (
      <div className="absolute left-3.5 top-3.5 z-20 flex flex-col gap-2 rounded-2xl border border-white/25 bg-slate-900/85 p-2 shadow-md">
        <span className="h-5 w-5 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
        <span className="h-5 w-5 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
      </div>
    );
  }

  return (
    <div className="absolute left-3.5 top-3.5 z-20 grid h-16 w-16 grid-cols-2 place-items-center gap-1 rounded-2xl border border-white/25 bg-slate-900/85 p-2 shadow-md">
      <span className="h-5 w-5 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
      <span className="h-3 w-3 rounded-full bg-amber-200/80" />
      <span className="h-5 w-5 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
      <span className="h-5 w-5 rounded-full bg-slate-700 ring-2 ring-slate-500/70" />
    </div>
  );
}

export default function CasePreviewCanvas({
  phoneModel = null,
  caseType = null,
  blankColor = 'Black',
  imageUrl = '',
  customText = '',
  customization = {},
  size = 'lg',
  interactive = false,
  onOffsetChange,
}) {
  const dragStateRef = useRef(null);

  const dims = SIZE_DIMENSIONS[size] || SIZE_DIMENSIONS.lg;
  const aspectRatio =
    phoneModel?.dimensionsMm?.widthMm && phoneModel?.dimensionsMm?.heightMm
      ? phoneModel.dimensionsMm.widthMm / phoneModel.dimensionsMm.heightMm
      : 0.49;

  const computedWidth = dims.width;
  const computedHeight = Math.round(computedWidth / aspectRatio);
  const resolvedImage = resolveAssetUrl(imageUrl);

  const scale = customization.scale ?? 1;
  const offsetX = customization.offsetX ?? 0;
  const offsetY = customization.offsetY ?? 0;
  const rotation = customization.rotation ?? 0;
  const backgroundColor = customization.backgroundColor || '#0f172a';
  const textColor = customization.textColor || '#ffffff';
  const fontClass = FONT_CLASS_MAP[customization.fontFamily] || 'font-sans';
  const filterCss = FILTER_CSS_MAP[customization.filter] || 'none';

  const handlePointerDown = (event) => {
    if (!interactive || typeof onOffsetChange !== 'function') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: offsetX,
      originY: offsetY,
    };
  };

  const handlePointerMove = (event) => {
    if (!interactive || !dragStateRef.current || typeof onOffsetChange !== 'function') {
      return;
    }
    const dx = event.clientX - dragStateRef.current.startX;
    const dy = event.clientY - dragStateRef.current.startY;
    onOffsetChange({
      offsetX: Math.max(-140, Math.min(140, Math.round(dragStateRef.current.originX + dx))),
      offsetY: Math.max(-220, Math.min(220, Math.round(dragStateRef.current.originY + dy))),
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const blankBorderClass =
    blankColor.toLowerCase() === 'white'
      ? 'ring-slate-200 border-slate-200'
      : blankColor.toLowerCase() === 'clear'
        ? 'ring-slate-300/80 border-white/80'
        : 'ring-slate-800 border-slate-900';

  return (
    <div className="flex flex-col items-center justify-center">
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          width: `${computedWidth}px`,
          height: `${computedHeight}px`,
          backgroundColor,
        }}
        className={`relative overflow-hidden rounded-[34px] border-[6px] shadow-2xl ring-2 transition-shadow ${blankBorderClass} ${
          interactive ? 'cursor-grab touch-none active:cursor-grabbing' : ''
        }`}
      >
        {/* Artwork Layer */}
        {resolvedImage && (
          <img
            src={resolvedImage}
            alt="Custom phone case design preview"
            draggable={false}
            style={{
              transform: `translate(${offsetX}px, ${offsetY}px) scale(${scale}) rotate(${rotation}deg)`,
              filter: filterCss,
            }}
            className="pointer-events-none h-full w-full select-none object-cover transition-transform duration-75"
          />
        )}

        {/* Custom Text Overlay */}
        {customText && customText.trim() && (
          <div className="pointer-events-none absolute inset-x-4 bottom-12 z-10 flex justify-center">
            <p
              style={{ color: textColor }}
              className={`break-words text-center text-lg font-bold tracking-wide drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)] ${fontClass}`}
            >
              {customText}
            </p>
          </div>
        )}

        {/* MagSafe Ring Indicator */}
        {caseType?.supportsMagSafe && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[5px] border-white/50 shadow-inner">
            <div className="h-3 w-1 rounded-full bg-white/50 translate-y-14" />
          </div>
        )}

        {/* Matte / Glossy Sheen */}
        <div
          className={`pointer-events-none absolute inset-0 z-10 ${
            caseType?.finish === 'GLOSSY'
              ? 'bg-gradient-to-tr from-transparent via-white/15 to-white/25'
              : 'bg-gradient-to-b from-white/5 to-black/15'
          }`}
        />

        {/* Camera Cutout */}
        <CameraIsland layout={phoneModel?.cameraLayout} />

        {/* Optional Mockup Frame Overlay */}
        {phoneModel?.mockupImageUrl && (
          <img
            src={resolveAssetUrl(phoneModel.mockupImageUrl)}
            alt=""
            className="pointer-events-none absolute inset-0 z-20 h-full w-full object-fill"
          />
        )}
      </div>

      {interactive && (
        <p className="mt-3 text-xs font-medium text-slate-500">
          Drag directly on the case to reposition your artwork
        </p>
      )}
    </div>
  );
}
