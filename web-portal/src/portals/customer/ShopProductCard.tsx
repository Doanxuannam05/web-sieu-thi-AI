import React from 'react';
import { ProductImage } from '../../components/ProductImage';
import { formatVnd } from '../../services/api';

export interface ShopProductItem {
  productId: number;
  name: string;
  unit: string;
  effectivePrice: number;
  totalStock: number;
  imageUrl?: string | null;
  categoryName?: string;
  hasNearExpiryBatch?: boolean;
}

interface ShopProductCardProps {
  product: ShopProductItem;
  priority?: boolean;
  onAdd: (item: {
    productId: number;
    name: string;
    unit: string;
    price: number;
    stock: number;
    imageUrl?: string | null;
    categoryName?: string;
  }) => void;
}

export const ShopProductCard: React.FC<ShopProductCardProps> = React.memo(
  ({ product: p, priority = false, onAdd }) => {
    return (
      <div className="group bg-white rounded-2xl border border-slate-200/70 overflow-hidden flex flex-col justify-between shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-200/50">
        <div>
          <div className="relative h-44 w-full bg-slate-100 overflow-hidden">
            <ProductImage
              src={p.imageUrl}
              alt={p.name}
              categoryName={p.categoryName}
              priority={priority}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              iconClassName="w-10 h-10"
            />
            {p.hasNearExpiryBatch && (
              <span
                className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-amber-50/95 border border-amber-200 text-amber-800 text-[10px] font-bold shadow-xs"
                title="Ưu đãi xả kho cận date"
              >
                Cận date
              </span>
            )}
          </div>
          <div className="p-4 pb-0">
            <span className="text-[11px] font-medium text-slate-400">{p.categoryName}</span>
            <h4 className="font-bold text-slate-900 text-sm leading-snug mt-0.5 line-clamp-2 min-h-[2.5rem]">
              {p.name}
            </h4>
            <p className="text-xs text-slate-400 mt-1">
              Còn {p.totalStock} {p.unit}
            </p>
          </div>
        </div>
        <div className="p-4 pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
          <span className="font-extrabold text-base text-slate-900">{formatVnd(p.effectivePrice)}</span>
          <button
            type="button"
            disabled={p.totalStock <= 0}
            onClick={() =>
              onAdd({
                productId: p.productId,
                name: p.name,
                unit: p.unit,
                price: p.effectivePrice,
                stock: p.totalStock,
                imageUrl: p.imageUrl,
                categoryName: p.categoryName,
              })
            }
            className="px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-rose-600 text-white text-xs font-semibold transition-all duration-150 active:scale-95 disabled:opacity-30 cursor-pointer"
          >
            + Thêm
          </button>
        </div>
      </div>
    );
  }
);

ShopProductCard.displayName = 'ShopProductCard';

export const ProductCardSkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
    {Array.from({ length: count }, (_, idx) => (
      <div
        key={idx}
        className="bg-white rounded-2xl border border-slate-200/70 overflow-hidden shadow-xs animate-pulse"
      >
        <div className="h-44 w-full bg-slate-200/70" />
        <div className="p-4 space-y-2.5">
          <div className="h-3 w-20 rounded bg-slate-200/80" />
          <div className="h-4 w-4/5 rounded bg-slate-200/90" />
          <div className="h-3 w-1/3 rounded bg-slate-200/70" />
          <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
            <div className="h-5 w-20 rounded bg-slate-200" />
            <div className="h-7 w-16 rounded-full bg-slate-200" />
          </div>
        </div>
      </div>
    ))}
  </div>
);
