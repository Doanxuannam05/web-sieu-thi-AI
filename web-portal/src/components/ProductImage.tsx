import React, { useEffect, useRef, useState } from 'react';
import { Package } from 'lucide-react';
import { resolveMediaUrl } from '../services/api';

interface ProductImageProps {
  src?: string | null;
  alt: string;
  categoryName?: string | null;
  className?: string;
  iconClassName?: string;
  priority?: boolean;
}

function getCategoryPalette(categoryName?: string | null): string {
  const n = (categoryName || '').toLowerCase();
  if (n.includes('rau') || n.includes('củ')) return 'bg-emerald-50 text-emerald-600';
  if (n.includes('trái cây') || n.includes('quả')) return 'bg-lime-50 text-lime-600';
  if (n.includes('thịt') || n.includes('hải sản') || n.includes('cá')) return 'bg-rose-50 text-rose-600';
  if (n.includes('sữa') || n.includes('trứng')) return 'bg-sky-50 text-sky-600';
  if (n.includes('khô') || n.includes('gia vị') || n.includes('gạo')) return 'bg-amber-50 text-amber-600';
  if (n.includes('uống') || n.includes('nước') || n.includes('cà phê')) return 'bg-cyan-50 text-cyan-600';
  if (n.includes('bánh') || n.includes('kẹo')) return 'bg-purple-50 text-purple-600';
  if (n.includes('đông lạnh')) return 'bg-indigo-50 text-indigo-600';
  if (n.includes('hóa mỹ phẩm') || n.includes('gia dụng')) return 'bg-teal-50 text-teal-600';
  if (n.includes('chăm sóc') || n.includes('bé')) return 'bg-pink-50 text-pink-600';
  return 'bg-slate-100 text-slate-400';
}

export const ProductImage: React.FC<ProductImageProps> = React.memo(
  ({
    src,
    alt,
    categoryName,
    className = 'w-full h-full object-cover',
    iconClassName = 'w-6 h-6',
    priority = false,
  }) => {
    const resolved = resolveMediaUrl(src);
    const imgRef = useRef<HTMLImageElement | null>(null);
    const [failed, setFailed] = useState(false);
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
      setFailed(false);
      const img = imgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        setLoaded(true);
      } else {
        setLoaded(false);
      }
    }, [resolved]);

    if (!resolved || failed) {
      return (
        <div
          className={`w-full h-full flex items-center justify-center ${getCategoryPalette(
            categoryName
          )}`}
        >
          <Package className={iconClassName} />
        </div>
      );
    }

    const fetchPriorityAttr = {
      fetchPriority: priority ? 'high' : 'auto',
    } as Record<string, string>;

    return (
      <div className="relative w-full h-full bg-slate-100 overflow-hidden">
        <img
          ref={imgRef}
          src={resolved}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          {...fetchPriorityAttr}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`${className} transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    );
  }
);

ProductImage.displayName = 'ProductImage';
