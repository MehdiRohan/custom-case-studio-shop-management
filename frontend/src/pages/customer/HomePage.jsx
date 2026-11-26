import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  Palette,
  Printer,
  Shield,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { customerApi } from '../../api/customerApi.js';
import LazyImage from '../../components/common/LazyImage.jsx';
import {
  CardGridSkeleton,
  DesignGallerySkeleton,
} from '../../components/common/SkeletonLoader.jsx';
import CustomPhotoUploader from '../../components/customer/CustomPhotoUploader.jsx';
import { useSelection } from '../../context/SelectionContext.jsx';
import { formatMoney } from '../../utils/format.js';

export default function HomePage() {
  const navigate = useNavigate();
  const {
    catalogVersion,
    selectPhoneModel,
    selectCatalogDesign,
    resetSelection,
  } = useSelection();

  const [popularModels, setPopularModels] = useState([]);
  const [featuredDesigns, setFeaturedDesigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);

  const loadHighlights = useCallback(async () => {
    setLoading(true);
    try {
      const [modelsRes, designsRes] = await Promise.all([
        customerApi.listModels({ popularOnly: true }),
        customerApi.listDesigns({ featuredOnly: true }),
      ]);
      setPopularModels((modelsRes.data || []).slice(0, 6));
      setFeaturedDesigns((designsRes.data || []).slice(0, 8));
    } catch {
      // Kiosk renders hero gracefully even if initial list fetch fails
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHighlights();
  }, [loadHighlights, catalogVersion]);

  const handleStartFresh = () => {
    resetSelection();
    navigate('/brands');
  };

  const handleQuickModel = (model) => {
    selectPhoneModel(model);
    navigate('/case-types');
  };

  const handleQuickDesign = (design) => {
    selectCatalogDesign(design);
    navigate(`/designs/${design.slug}`);
  };

  const handlePhotoUploaded = () => {
    navigate('/designs/custom-upload');
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-6 sm:px-6 sm:py-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-indigo-600 to-purple-700 p-6 text-white shadow-xl sm:p-10">
        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-sm">
              <Sparkles className="h-4 w-4" />
              Ready in Minutes • Custom UV Print
            </span>

            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Create Your Custom Phone Case Right Here
            </h1>

            <p className="max-w-xl text-base text-indigo-100 sm:text-lg">
              Pick your phone model, choose a protective case style, and customize with our studio artwork or your favorite photo.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={handleStartFresh}
                className="touch-card inline-flex items-center gap-3 rounded-2xl bg-white px-7 py-4 text-lg font-extrabold text-brand-700 shadow-lg hover:bg-indigo-50"
              >
                <span>Start Designing</span>
                <ArrowRight className="h-6 w-6" />
              </button>

              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="touch-card inline-flex items-center gap-3 rounded-2xl border-2 border-white/35 bg-white/10 px-6 py-4 text-base font-bold text-white backdrop-blur-sm hover:bg-white/20"
              >
                <Camera className="h-5 w-5" />
                <span>Use Your Photo</span>
              </button>
            </div>
          </div>

          {/* 3-Step Visual Guide */}
          <div className="grid gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
            <div className="flex items-center gap-4 rounded-2xl bg-white/15 p-4 backdrop-blur-sm">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                <Smartphone className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-bold">1. Pick Phone &amp; Case</p>
                <p className="text-xs text-indigo-100">
                  Matte TPU, MagSafe Clear, Glass, or Armor
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl bg-white/15 p-4 backdrop-blur-sm">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                <Palette className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-bold">2. Customize Artwork</p>
                <p className="text-xs text-indigo-100">
                  Zoom, rotate, add custom name or photo
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl bg-white/15 p-4 backdrop-blur-sm">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                <Printer className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-bold">3. Sent to Print Counter</p>
                <p className="text-xs text-indigo-100">
                  Instant sync with our counter print station
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Popular Phone Quick Shortcuts */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
              Popular Phones — Quick Start
            </h2>
            <p className="text-sm text-slate-500">
              Tap your phone to jump straight to case selection
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/brands')}
            className="touch-card inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-200"
          >
            All Brands
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <CardGridSkeleton count={6} cardHeightClass="h-24" />
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {popularModels.map((model) => (
              <button
                key={model.id}
                type="button"
                onClick={() => handleQuickModel(model)}
                className="touch-card group flex items-center justify-between rounded-2xl border-2 border-slate-200 bg-white p-4 text-left shadow-sm hover:border-brand-500 hover:bg-brand-50/30"
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 group-hover:bg-brand-100 group-hover:text-brand-700">
                    <Smartphone className="h-7 w-7" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                      {model.brand?.name}
                    </p>
                    <p className="text-lg font-bold text-slate-900">
                      {model.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {model._count?.caseStocks ?? 0} case options in stock
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-5 w-5 text-slate-400 group-hover:translate-x-0.5 group-hover:text-brand-600" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Featured Designs Strip */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
              Trending Studio Designs
            </h2>
            <p className="text-sm text-slate-500">
              Tap any artwork to preview and customize on your phone case
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/designs')}
            className="touch-card inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-200"
          >
            Browse All
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <DesignGallerySkeleton count={4} />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {featuredDesigns.map((design) => (
              <button
                key={design.id}
                type="button"
                onClick={() => handleQuickDesign(design)}
                className="touch-card group overflow-hidden rounded-3xl border-2 border-slate-200 bg-white text-left shadow-sm hover:border-brand-500 hover:shadow-md"
              >
                <LazyImage
                  src={design.thumbnailUrl || design.imageUrl}
                  alt={design.title}
                  wrapperClassName="aspect-[3/4] w-full bg-slate-100"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="p-3.5">
                  <p className="truncate text-base font-bold text-slate-900">
                    {design.title}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className="text-slate-500">{design.category?.name}</span>
                    <span className="font-bold text-brand-600">
                      {design.extraPrice > 0
                        ? `+${formatMoney(design.extraPrice)}`
                        : 'Included'}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Bottom Case Benefits Strip */}
      <section className="grid gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-3">
        <div className="flex items-center gap-3">
          <Shield className="h-8 w-8 shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-bold text-slate-900">
              Scratch-Resistant UV Ink
            </p>
            <p className="text-xs text-slate-500">
              Vivid colors cured for long-lasting daily protection
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Camera className="h-8 w-8 shrink-0 text-brand-600" />
          <div>
            <p className="text-sm font-bold text-slate-900">
              Your Photos Welcome
            </p>
            <p className="text-xs text-slate-500">
              Upload directly from this tablet or take a live picture
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Sparkles className="h-8 w-8 shrink-0 text-purple-600" />
          <div>
            <p className="text-sm font-bold text-slate-900">
              Real-Time Stock Check
            </p>
            <p className="text-xs text-slate-500">
              Only available blank cases are selectable at checkout
            </p>
          </div>
        </div>
      </section>

      <CustomPhotoUploader
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={handlePhotoUploaded}
      />
    </div>
  );
}
