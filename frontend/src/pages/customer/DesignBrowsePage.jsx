import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Check, Palette, Sparkles, Type } from 'lucide-react';
import { customerApi } from '../../api/customerApi.js';
import LazyImage from '../../components/common/LazyImage.jsx';
import { DesignGallerySkeleton } from '../../components/common/SkeletonLoader.jsx';
import CustomPhotoUploader from '../../components/customer/CustomPhotoUploader.jsx';
import PriceSummaryBar from '../../components/customer/PriceSummaryBar.jsx';
import TouchSearchBar from '../../components/customer/TouchSearchBar.jsx';
import { useSelection } from '../../context/SelectionContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatMoney, getErrorMessage } from '../../utils/format.js';

export default function DesignBrowsePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const {
    phoneModel,
    caseType,
    blankColor,
    designTemplate: selectedDesign,
    designSource,
    hasDesignSelected,
    pricing,
    catalogVersion,
    selectCatalogDesign,
    selectCustomTextMode,
  } = useSelection();

  const [designs, setDesigns] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);

  const loadDesigns = useCallback(async () => {
    setLoading(true);
    try {
      const [designsRes, categoriesRes] = await Promise.all([
        customerApi.listDesigns(),
        customerApi.listDesignCategories(),
      ]);
      setDesigns(designsRes.data || []);
      setCategories(categoriesRes.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load design gallery'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDesigns();
  }, [loadDesigns, catalogVersion]);

  const filteredDesigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return designs.filter((d) => {
      if (categoryId && String(d.categoryId) !== categoryId) return false;
      if (featuredOnly && !d.isFeatured) return false;
      if (!q) return true;

      const tagsMatch = Array.isArray(d.tags)
        ? d.tags.some((t) => t.toLowerCase().includes(q))
        : false;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.category?.name || '').toLowerCase().includes(q) ||
        tagsMatch
      );
    });
  }, [designs, categoryId, featuredOnly, search]);

  const handleSelectDesign = (design) => {
    selectCatalogDesign(design);
    navigate(`/designs/${design.slug}`);
  };

  const handleCustomText = () => {
    selectCustomTextMode();
    navigate('/designs/custom-text');
  };

  const handlePhotoUploaded = () => {
    navigate('/designs/custom-upload');
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-brand-600">
            Step 4 of 5
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">
            Choose Artwork or Upload a Photo
          </h1>
          <p className="mt-1 text-base text-slate-500">
            Select a studio design below, upload your own photo, or create custom text
          </p>
        </div>

        {/* Big Custom Photo + Custom Text Quick Options */}
        <div className="grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="touch-card flex items-center gap-4 rounded-3xl border-2 border-indigo-200 bg-gradient-to-r from-brand-50 to-indigo-50 p-5 text-left shadow-sm hover:border-brand-500"
          >
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-md">
              <Camera className="h-7 w-7" />
            </div>
            <div>
              <p className="text-lg font-extrabold text-slate-900">
                Upload Your Own Photo
              </p>
              <p className="text-sm text-slate-600">
                Gallery picture or live tablet camera • No extra fee
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={handleCustomText}
            className="touch-card flex items-center gap-4 rounded-3xl border-2 border-purple-200 bg-gradient-to-r from-purple-50 to-pink-50 p-5 text-left shadow-sm hover:border-purple-500"
          >
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-purple-600 text-white shadow-md">
              <Type className="h-7 w-7" />
            </div>
            <div>
              <p className="text-lg font-extrabold text-slate-900">
                Custom Text &amp; Solid Color
              </p>
              <p className="text-sm text-slate-600">
                Pick a solid background &amp; add your name or quote
              </p>
            </div>
          </button>
        </div>

        {/* Search + Category Pills */}
        <div className="space-y-3">
          <TouchSearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search artwork by style, color, or keyword..."
          />

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setCategoryId('');
                setFeaturedOnly(false);
              }}
              className={`touch-card shrink-0 rounded-2xl px-4 py-2.5 text-sm font-bold ${
                categoryId === '' && !featuredOnly
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              All Designs
            </button>

            <button
              type="button"
              onClick={() => setFeaturedOnly((v) => !v)}
              className={`touch-card inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-bold ${
                featuredOnly
                  ? 'bg-purple-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              Featured
            </button>

            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(String(cat.id))}
                className={`touch-card shrink-0 rounded-2xl px-4 py-2.5 text-sm font-bold ${
                  categoryId === String(cat.id)
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Design Gallery Grid */}
        {loading ? (
          <DesignGallerySkeleton count={8} />
        ) : filteredDesigns.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <Palette className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-lg font-bold text-slate-800">
              No designs match your filter
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryId('');
                setFeaturedOnly(false);
              }}
              className="touch-card mt-4 rounded-2xl bg-brand-600 px-5 py-3 text-sm font-bold text-white"
            >
              Show All Designs
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {filteredDesigns.map((design) => {
              const isSelected =
                designSource === 'CATALOG' && selectedDesign?.id === design.id;

              return (
                <button
                  key={design.id}
                  type="button"
                  onClick={() => handleSelectDesign(design)}
                  className={`touch-card group relative overflow-hidden rounded-3xl border-2 bg-white text-left shadow-sm ${
                    isSelected
                      ? 'border-brand-600 ring-4 ring-brand-500/20'
                      : 'border-slate-200 hover:border-brand-400 hover:shadow-md'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-white shadow-md">
                      <Check className="h-5 w-5" />
                    </span>
                  )}

                  {design.isFeatured && (
                    <span className="absolute left-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                      <Sparkles className="h-3 w-3 text-amber-300" />
                      Featured
                    </span>
                  )}

                  <LazyImage
                    src={design.thumbnailUrl || design.imageUrl}
                    alt={design.title}
                    wrapperClassName="aspect-[3/4] w-full bg-slate-100"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />

                  <div className="p-3.5">
                    <p className="truncate text-base font-extrabold text-slate-900">
                      {design.title}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-slate-500">
                        {design.category?.name}
                      </span>
                      <span className="shrink-0 font-bold text-brand-600">
                        {design.extraPrice > 0
                          ? `+${formatMoney(design.extraPrice)}`
                          : 'Included'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <PriceSummaryBar
        onBack={() => navigate('/case-types')}
        backLabel="Case Types"
        title={
          caseType
            ? `${phoneModel?.name || ''} • ${caseType.name} (${blankColor})`
            : 'Choose a design to preview'
        }
        subtitle="Tap any artwork above to customize & preview"
        price={caseType ? pricing.estimatedTotal : null}
        onNext={
          hasDesignSelected
            ? () =>
                navigate(
                  designSource === 'CATALOG' && selectedDesign
                    ? `/designs/${selectedDesign.slug}`
                    : designSource === 'CUSTOMER_UPLOAD'
                      ? '/designs/custom-upload'
                      : '/designs/custom-text'
                )
            : undefined
        }
        nextLabel="Customize Design"
      />

      <CustomPhotoUploader
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={handlePhotoUploaded}
      />
    </div>
  );
}
