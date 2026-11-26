import { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { resolveAssetUrl } from '../../api/client.js';

export default function LazyImage({
  src,
  alt = '',
  className = '',
  wrapperClassName = '',
  fallback = null,
  rootMargin = '180px',
  draggable = true,
  ...rest
}) {
  const containerRef = useRef(null);
  const resolvedSrc = resolveAssetUrl(src);

  const [inView, setInView] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const [loaded, setLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setHasError(false);
  }, [resolvedSrc]);

  useEffect(() => {
    if (inView || !containerRef.current || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin }
    );

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [inView, rootMargin]);

  if (!resolvedSrc || hasError) {
    return (
      <div
        ref={containerRef}
        className={`flex items-center justify-center bg-slate-100 text-slate-400 ${wrapperClassName}`}
      >
        {fallback || <ImageOff className="h-5 w-5" />}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${wrapperClassName}`}
    >
      {!loaded && (
        <div className="animate-shimmer absolute inset-0" aria-hidden="true" />
      )}

      {inView && (
        <img
          src={resolvedSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={draggable}
          onLoad={() => setLoaded(true)}
          onError={() => setHasError(true)}
          className={`${className} transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
          {...rest}
        />
      )}
    </div>
  );
}
