import { useRef, useState } from 'react';
import { AlertCircle, Camera, ImagePlus, Loader2, X } from 'lucide-react';
import { customerApi } from '../../api/customerApi.js';
import { useSelection } from '../../context/SelectionContext.jsx';
import { getErrorMessage } from '../../utils/format.js';

export default function CustomPhotoUploader({ isOpen, onClose, onUploaded }) {
  const { stationCode, selectUploadedAsset } = useSelection();
  const galleryInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleFilePicked = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');
    setUploading(true);
    try {
      const res = await customerApi.uploadCustomerPhoto(file, stationCode);
      selectUploadedAsset(res.data);
      onUploaded?.(res.data);
      onClose?.();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to upload photo. Please try another image.'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Upload Your Own Photo
            </h2>
            <p className="text-sm text-slate-500">
              Choose a picture from this tablet or take a new photo
            </p>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          {error && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <input
            ref={galleryInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFilePicked}
            className="sr-only"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFilePicked}
            className="sr-only"
          />

          {uploading ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Loader2 className="h-10 w-10 animate-spin text-brand-600" />
              <p className="mt-3 text-base font-semibold text-slate-800">
                Optimizing your photo for high-res case printing...
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="touch-card flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-slate-200 bg-slate-50 p-6 text-center hover:border-brand-400 hover:bg-brand-50/40"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-md">
                  <ImagePlus className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-base font-bold text-slate-900">
                    Tablet Gallery
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Pick saved PNG / JPG / WebP
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="touch-card flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-slate-200 bg-slate-50 p-6 text-center hover:border-emerald-400 hover:bg-emerald-50/40"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md">
                  <Camera className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-base font-bold text-slate-900">
                    Take a Photo
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Use Samsung Tab camera
                  </p>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
