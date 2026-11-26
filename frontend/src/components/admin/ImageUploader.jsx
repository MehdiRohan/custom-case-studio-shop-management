import { useEffect, useId, useRef, useState } from 'react';
import { ImagePlus, Link2, Trash2, Upload } from 'lucide-react';
import { resolveAssetUrl } from '../../api/client.js';

const DEFAULT_ACCEPT = 'image/png,image/jpeg,image/webp';

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImageUploader({
  label = 'Image',
  value = '',
  file = null,
  onChange,
  accept = DEFAULT_ACCEPT,
  maxSizeMb = 15,
  helperText = 'PNG, JPG, or WebP',
  allowUrlInput = true,
  disabled = false,
  error = '',
}) {
  const inputId = useId();
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState('');
  const [objectUrl, setObjectUrl] = useState('');
  const [showUrlField, setShowUrlField] = useState(false);

  useEffect(() => {
    if (!file) {
      setObjectUrl('');
      return undefined;
    }
    const nextUrl = URL.createObjectURL(file);
    setObjectUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [file]);

  const previewUrl = objectUrl || resolveAssetUrl(value);
  const displayError = localError || error;

  const validateAndSelectFile = (selectedFile) => {
    if (!selectedFile) return;

    const allowedList = accept.split(',').map((t) => t.trim());
    if (
      allowedList.length > 0 &&
      selectedFile.type &&
      !allowedList.includes(selectedFile.type)
    ) {
      setLocalError(`Unsupported file type: ${selectedFile.type}`);
      return;
    }

    const maxBytes = maxSizeMb * 1024 * 1024;
    if (selectedFile.size > maxBytes) {
      setLocalError(`File exceeds ${maxSizeMb}MB limit`);
      return;
    }

    setLocalError('');
    onChange?.({ file: selectedFile, url: value });
  };

  const handleFileInputChange = (event) => {
    const picked = event.target.files?.[0];
    if (picked) {
      validateAndSelectFile(picked);
    }
    event.target.value = '';
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) {
      validateAndSelectFile(dropped);
    }
  };

  const handleClear = () => {
    setLocalError('');
    onChange?.({ file: null, url: '' });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-slate-700"
        >
          {label}
        </label>
        {allowUrlInput && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowUrlField((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>{showUrlField ? 'Hide URL input' : 'Use image URL'}</span>
          </button>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed p-4 transition-colors ${
          isDragging
            ? 'border-brand-500 bg-brand-50/50'
            : displayError
              ? 'border-rose-300 bg-rose-50/30'
              : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
        } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
      >
        <input
          id={inputId}
          ref={fileInputRef}
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={handleFileInputChange}
          className="sr-only"
        />

        {previewUrl ? (
          <div className="flex items-center gap-4">
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
              <img
                src={previewUrl}
                alt="Preview"
                className="h-full w-full object-contain p-1"
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-800">
                {file ? file.name : value}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {file
                  ? `${formatBytes(file.size)} • Ready for Sharp optimization`
                  : 'Current stored image'}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Replace
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center py-4 text-center"
          >
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
              <ImagePlus className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-slate-700">
              Click to upload or drag &amp; drop
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {helperText} (max {maxSizeMb}MB)
            </p>
          </button>
        )}
      </div>

      {allowUrlInput && showUrlField && (
        <input
          type="text"
          disabled={disabled}
          value={value || ''}
          onChange={(e) => {
            setLocalError('');
            onChange?.({ file: null, url: e.target.value });
          }}
          placeholder="/uploads/designs/example.png or https://..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
      )}

      {displayError && (
        <p className="text-xs font-medium text-rose-600">{displayError}</p>
      )}
    </div>
  );
}
