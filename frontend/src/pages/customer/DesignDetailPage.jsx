import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Camera,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { customerApi } from '../../api/customerApi.js';
import { DetailStudioSkeleton } from '../../components/common/SkeletonLoader.jsx';
import CasePreviewCanvas from '../../components/customer/CasePreviewCanvas.jsx';
import CustomPhotoUploader from '../../components/customer/CustomPhotoUploader.jsx';
import PriceSummaryBar from '../../components/customer/PriceSummaryBar.jsx';
import { useSelection } from '../../context/SelectionContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatMoney, getErrorMessage } from '../../utils/format.js';

const BACKGROUND_COLORS = [
  '#0f172a',
  '#ffffff',
  '#f1f5f9',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#10b981',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
];

const TEXT_COLORS = ['#ffffff', '#0f172a', '#fde047', '#f472b6', '#38bdf8'];

const PHOTO_FILTERS = [
  { id: 'none', label: 'Original' },
  { id: 'vivid', label: 'Vivid' },
  { id: 'warm', label: 'Warm' },
  { id: 'grayscale', label: 'B&W' },
];

const FONT_OPTIONS = [
  { id: 'sans', label: 'Modern' },
  { id: 'serif', label: 'Classic' },
  { id: 'mono', label: 'Mono' },
];

export default function DesignDetailPage() {
  const { identifier } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const {
    phoneModel,
    caseType,
    blankColor,
    designSource,
    designTemplate,
    uploadedAsset,
    customText,
    customization,
    catalogVersion,
    pricing,
    selectCatalogDesign,
    selectCustomTextMode,
    setCustomText,
    updateCustomization,
    resetCustomization,
  } = useSelection();

  const [loading, setLoading] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);

  const isUploadMode = identifier === 'custom-upload';
  const isTextMode = identifier === 'custom-text';

  const loadDesignIfNeeded = useCallback(async () => {
    if (isUploadMode) return;
    if (isTextMode) {
      if (designSource !== 'CUSTOM_TEXT') {
        selectCustomTextMode();
      }
      return;
    }

    if (
      catalogVersion === 0 &&
      designTemplate &&
      (designTemplate.slug === identifier ||
        String(designTemplate.id) === identifier)
    ) {
      return;
    }

    setLoading(true);
    try {
      const res = await customerApi.getDesign(identifier);
      selectCatalogDesign(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Design template not found'));
      navigate('/designs', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [
    identifier,
    isUploadMode,
    isTextMode,
    designSource,
    designTemplate,
    catalogVersion,
    selectCatalogDesign,
    selectCustomTextMode,
    toast,
    navigate,
  ]);

  useEffect(() => {
    loadDesignIfNeeded();
  }, [loadDesignIfNeeded]);

  const activeImageUrl = isTextMode
    ? ''
    : isUploadMode
      ? uploadedAsset?.publicUrl || ''
      : designTemplate?.imageUrl || '';

  const needsPhoneFirst = !phoneModel || !caseType;

  const handleNext = () => {
    if (needsPhoneFirst) {
      navigate('/brands');
      return;
    }
    navigate('/summary');
  };

  if (loading) {
    return <DetailStudioSkeleton />;
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid items-start gap-8 lg:grid-cols-12">
          {/* Interactive Live Case Canvas */}
          <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-gradient-to-b from-slate-100 to-slate-200/70 p-6 shadow-inner sm:p-8 lg:sticky lg:top-24 lg:col-span-6">
            {isUploadMode && !uploadedAsset ? (
              <div className="flex flex-col items-center py-12 text-center">
                <Camera className="h-14 w-14 text-slate-400" />
                <p className="mt-3 text-lg font-bold text-slate-800">
                  No photo uploaded yet
                </p>
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="touch-card mt-4 rounded-2xl bg-brand-600 px-6 py-3.5 text-base font-bold text-white shadow-md"
                >
                  Upload Photo Now
                </button>
              </div>
            ) : (
              <CasePreviewCanvas
                phoneModel={phoneModel}
                caseType={caseType}
                blankColor={blankColor}
                imageUrl={activeImageUrl}
                customText={customText}
                customization={customization}
                size="lg"
                interactive={Boolean(activeImageUrl)}
                onOffsetChange={(offset) => updateCustomization(offset)}
              />
            )}
          </div>

          {/* Touch Controls Panel */}
          <div className="space-y-5 lg:col-span-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-600">
                    {isUploadMode
                      ? 'Customer Photo Studio'
                      : isTextMode
                        ? 'Custom Text Studio'
                        : designTemplate?.category?.name || 'Studio Design'}
                  </span>
                  <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
                    {isUploadMode
                      ? uploadedAsset?.originalName || 'Your Uploaded Photo'
                      : isTextMode
                        ? 'Custom Text & Color Case'
                        : designTemplate?.title || 'Customize Case'}
                  </h1>
                </div>

                {!isTextMode && (
                  <span className="rounded-xl bg-indigo-50 px-3 py-1.5 text-sm font-extrabold text-brand-700">
                    {designTemplate?.extraPrice > 0
                      ? `+${formatMoney(designTemplate.extraPrice)}`
                      : 'Included'}
                  </span>
                )}
              </div>

              {needsPhoneFirst && (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
                  Previewing on standard phone frame — tap{' '}
                  <strong>Choose Your Phone</strong> below to pick your phone model &amp; case.
                </div>
              )}
            </div>

            {/* Artwork Zoom, Rotate & Filter Controls */}
            {!isTextMode && activeImageUrl && (
              <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <SlidersHorizontal className="h-4 w-4 text-brand-600" />
                    <span>Adjust Artwork</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {isUploadMode && (
                      <button
                        type="button"
                        onClick={() => setUploadOpen(true)}
                        className="touch-card inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Change Photo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={resetCustomization}
                      className="touch-card rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                {/* Big Touch Zoom + Rotate Buttons */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() =>
                      updateCustomization({
                        scale: Math.max(0.6, Number((customization.scale - 0.1).toFixed(2))),
                      })
                    }
                    className="touch-card flex h-14 items-center justify-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-slate-50 text-sm font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <ZoomOut className="h-5 w-5" />
                    Zoom -
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateCustomization({
                        scale: Math.min(2.4, Number((customization.scale + 0.1).toFixed(2))),
                      })
                    }
                    className="touch-card flex h-14 items-center justify-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-slate-50 text-sm font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <ZoomIn className="h-5 w-5" />
                    Zoom +
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateCustomization({
                        rotation: (customization.rotation - 15) % 360,
                      })
                    }
                    className="touch-card flex h-14 items-center justify-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-slate-50 text-sm font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-5 w-5" />
                    -15°
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateCustomization({
                        rotation: (customization.rotation + 15) % 360,
                      })
                    }
                    className="touch-card flex h-14 items-center justify-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-slate-50 text-sm font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <RotateCw className="h-5 w-5" />
                    +15°
                  </button>
                </div>

                {/* Filters */}
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Photo Tone
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {PHOTO_FILTERS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => updateCustomization({ filter: f.id })}
                        className={`touch-card rounded-xl py-2.5 text-xs font-bold ${
                          customization.filter === f.id
                            ? 'bg-brand-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Background Color Picker */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="mb-3 text-sm font-bold text-slate-900">
                Background Color
              </p>
              <div className="flex flex-wrap gap-3">
                {BACKGROUND_COLORS.map((hex) => {
                  const selected = customization.backgroundColor === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateCustomization({ backgroundColor: hex })}
                      aria-label={`Background ${hex}`}
                      style={{ backgroundColor: hex }}
                      className={`touch-card h-11 w-11 rounded-full border-2 ${
                        selected
                          ? 'scale-110 border-brand-600 ring-4 ring-brand-500/25'
                          : 'border-slate-300'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Custom Name / Text Overlay */}
            <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Type className="h-4 w-4 text-purple-600" />
                <span>Add Custom Name or Text (Optional)</span>
              </div>

              <input
                type="text"
                maxLength={40}
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Type your name, initials, or quote..."
                className="h-14 w-full rounded-2xl border-2 border-slate-200 px-4 text-base font-medium focus:border-brand-500 focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  {FONT_OPTIONS.map((font) => (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() =>
                        updateCustomization({ fontFamily: font.id })
                      }
                      className={`touch-card rounded-xl px-3.5 py-2 text-xs font-bold ${
                        customization.fontFamily === font.id
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {font.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {TEXT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateCustomization({ textColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={`touch-card h-8 w-8 rounded-full border-2 ${
                        customization.textColor === hex
                          ? 'scale-110 border-brand-600 ring-2 ring-brand-500/30'
                          : 'border-slate-300'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <PriceSummaryBar
        onBack={() => navigate('/designs')}
        backLabel="All Designs"
        title={
          needsPhoneFirst
            ? 'Design Saved — Pick Your Phone Next'
            : `${phoneModel.name} • ${caseType.name}`
        }
        subtitle={
          needsPhoneFirst
            ? 'Your artwork & text edits will stay ready'
            : `${blankColor} blank case`
        }
        price={needsPhoneFirst ? null : pricing.estimatedTotal}
        onNext={handleNext}
        nextLabel={needsPhoneFirst ? 'Choose Your Phone' : 'Review & Order'}
        nextDisabled={
          (isUploadMode && !uploadedAsset) ||
          (isTextMode && !customText.trim())
        }
      />

      <CustomPhotoUploader
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
      />
    </div>
  );
}
