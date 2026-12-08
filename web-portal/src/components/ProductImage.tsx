import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { resolveMediaUrl } from '../services/api';

interface ProductImageProps {
  src?: string | null;
  alt: string;
  categoryName?: string | null;
  className?: string;
  iconClassName?: string;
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

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  categoryName,
  className = 'w-full h-full object-cover',
  iconClassName = 'w-6 h-6',
}) => {
  const resolved = resolveMediaUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (!resolved || failed) {
    return (
      <div className={`w-full h-full flex items-center justify-center ${getCategoryPalette(categoryName)}`}>
        <Package className={iconClassName} />
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
