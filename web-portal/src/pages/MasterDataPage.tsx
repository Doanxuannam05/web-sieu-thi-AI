import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, Upload, X } from 'lucide-react';
import { api, formatVnd } from '../services/api';
import { ProductImage } from '../components/ProductImage';

export const MasterDataPage: React.FC = () => {
  const [subTab, setSubTab] = useState<'products' | 'categories' | 'branch-pricing'>('products');
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<string>('');
  const [prodPage, setProdPage] = useState(1);
  const [branchPage, setBranchPage] = useState(1);
  const PAGE_SIZE = 10;

  // Product modal
  const [prodModal, setProdModal] = useState(false);
  const [editingProd, setEditingProd] = useState<any | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const [prodForm, setProdForm] = useState({
    barcode: '',
    name: '',
    categoryId: 1,
    unit: 'Gói',
    basePrice: 25000,
    imageUrl: '',
    description: '',
    nutritionTags: 'Eat Clean',
    isActive: true,
  });

  // Branch pricing filters
  const [branchSearch, setBranchSearch] = useState('');
  const [branchFilterCat, setBranchFilterCat] = useState<string>('');

  // Category form
  const [catForm, setCatForm] = useState({ name: '', slug: '', description: '' });
  const [deletingCat, setDeletingCat] = useState<any | null>(null);
  const [deletingCatBusy, setDeletingCatBusy] = useState(false);

  // Branch pricing state
  const [selectedBranchId, setSelectedBranchId] = useState<number>(1);
  const [branchCatalog, setBranchCatalog] = useState<any[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});

  const loadMaster = async () => {
    const [pRes, cRes, bRes] = await Promise.all([
      api.get('/products', {
        params: {
          search: search || undefined,
          categoryId: filterCat ? Number(filterCat) : undefined,
        },
      }),
      api.get('/products/categories'),
      api.get('/branches', { params: { includeInactive: true } }),
    ]);
    setProducts(pRes.data);
    setCategories(cRes.data);
    setBranches(bRes.data);
    if (cRes.data.length > 0 && !editingProd) {
      setProdForm((f) => ({
        ...f,
        categoryId: cRes.data.some((c: any) => c.id === f.categoryId)
          ? f.categoryId
          : cRes.data[0].id,
      }));
    }
  };

  useEffect(() => {
    setProdPage(1);
    loadMaster();
  }, [search, filterCat]);

  const loadBranchCatalog = async (bId: number) => {
    const { data } = await api.get(`/products/branch/${bId}`, {
      params: { onlyAvailable: false },
    });
    setBranchCatalog(data);
    setBranchPage(1);
  };

  useEffect(() => {
    if (subTab === 'branch-pricing' && selectedBranchId) {
      loadBranchCatalog(selectedBranchId);
    }
  }, [subTab, selectedBranchId]);

  const openCreateProd = () => {
    setEditingProd(null);
    setProdForm({
      barcode: `8934563${Math.floor(100000 + Math.random() * 900000)}`,
      name: '',
      categoryId: categories[0]?.id || 1,
      unit: 'Gói',
      basePrice: 30000,
      imageUrl: '',
      description: '',
      nutritionTags: 'Eat Clean',
      isActive: true,
    });
    setProdModal(true);
  };

  const openEditProd = (p: any) => {
    setEditingProd(p);
    setProdForm({
      barcode: p.barcode,
      name: p.name,
      categoryId: p.categoryId,
      unit: p.unit,
      basePrice: p.basePrice,
      imageUrl: p.imageUrl || '',
      description: p.description || '',
      nutritionTags: p.nutritionTags || '',
      isActive: p.isActive,
    });
    setProdModal(true);
  };

  const handleUploadImage = async (file: File) => {
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post('/products/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setProdForm((prev) => ({ ...prev, imageUrl: data.imageUrl || '' }));
    } catch (err: any) {
      alert(err.response?.data?.error || 'Tải ảnh sản phẩm thất bại.');
    } finally {
      setUploadingImage(false);
    }
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedImageUrl = prodForm.imageUrl.trim() || null;
    try {
      if (editingProd) {
        await api.put(`/products/${editingProd.id}`, {
          name: prodForm.name,
          categoryId: Number(prodForm.categoryId),
          unit: prodForm.unit,
          basePrice: Number(prodForm.basePrice),
          imageUrl: cleanedImageUrl,
          description: prodForm.description || null,
          nutritionTags: prodForm.nutritionTags || null,
          isActive: prodForm.isActive,
        });
      } else {
        await api.post('/products', {
          barcode: prodForm.barcode,
          name: prodForm.name,
          categoryId: Number(prodForm.categoryId),
          unit: prodForm.unit,
          basePrice: Number(prodForm.basePrice),
          imageUrl: cleanedImageUrl,
          description: prodForm.description || null,
          nutritionTags: prodForm.nutritionTags || null,
        });
      }
      setProdModal(false);
      loadMaster();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Không thể lưu sản phẩm.');
    }
  };

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const name = catForm.name.trim();
      const slug =
        catForm.slug.trim() ||
        name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
      await api.post('/products/categories', {
        name,
        slug,
        description: catForm.description || null,
        icon: null,
      });
      setCatForm({ name: '', slug: '', description: '' });
      loadMaster();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Thêm danh mục thất bại.');
    }
  };

  const confirmDeleteCategory = async () => {
    if (!deletingCat || deletingCatBusy) return;
    setDeletingCatBusy(true);
    try {
      await api.delete(`/products/categories/${deletingCat.id}`);
      const deletedId = String(deletingCat.id);
      setDeletingCat(null);
      if (filterCat === deletedId) {
        setFilterCat('');
      } else {
        await loadMaster();
      }
    } catch (err: any) {
      alert(err.response?.data?.error || 'Xóa nhóm ngành hàng thất bại.');
      setDeletingCat(null);
      await loadMaster();
    } finally {
      setDeletingCatBusy(false);
    }
  };

  const saveBranchProduct = async (productId: number, branchPrice: number | null, isAvailable: boolean) => {
    try {
      await api.put(`/products/branch/${selectedBranchId}/${productId}`, {
        branchPrice,
        isAvailable,
      });
      loadBranchCatalog(selectedBranchId);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Cập nhật giá chi nhánh thất bại.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Sản phẩm gốc</h1>
          <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-lg">
            {[
              { key: 'products' as const, label: 'Danh sách SP' },
              { key: 'categories' as const, label: 'Nhóm ngành hàng' },
              { key: 'branch-pricing' as const, label: 'Giá theo chi nhánh' },
            ].map((t) => (
              <button
                key={t.key}
                onClick={() => setSubTab(t.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                  subTab === t.key ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {subTab === 'products' && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên hoặc mã vạch..."
              className="h-9 w-52 px-3.5 rounded-lg bg-white border border-zinc-200 text-xs outline-none focus:border-zinc-900"
            />
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
            >
              <option value="">Tất cả danh mục</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              onClick={openCreateProd}
              className="h-9 px-4 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer"
            >
              Thêm sản phẩm
            </button>
          </div>
        )}
      </div>

      {/* SUBTAB 1: MASTER PRODUCTS (GROUPED BY CATEGORY + PAGINATED) */}
      {subTab === 'products' && (() => {
        const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
        const pageItems = products.slice((prodPage - 1) * PAGE_SIZE, prodPage * PAGE_SIZE);
        return (
          <div className="space-y-4">
            {/* Category Group Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setFilterCat('')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    filterCat === ''
                      ? 'bg-zinc-950 text-white'
                      : 'bg-white border border-zinc-200 text-zinc-600 hover:border-zinc-900'
                  }`}
                >
                  Tất cả nhóm
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setFilterCat(String(c.id))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      filterCat === String(c.id)
                        ? 'bg-zinc-950 text-white'
                        : 'bg-white border border-zinc-200 text-zinc-600 hover:border-zinc-900'
                    }`}
                  >
                    {c.name} ({c.productCount ?? 0})
                  </button>
                ))}
              </div>
              <span className="text-xs text-zinc-400">
                {products.length === 0 ? 0 : (prodPage - 1) * PAGE_SIZE + 1}–
                {Math.min(prodPage * PAGE_SIZE, products.length)} / {products.length} sản phẩm
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
                    <tr>
                      <th className="px-6 py-3.5">Mã vạch</th>
                      <th className="px-4 py-3.5">Sản phẩm</th>
                      <th className="px-4 py-3.5">Nhóm sản phẩm</th>
                      <th className="px-4 py-3.5">ĐVT</th>
                      <th className="px-4 py-3.5 text-right">Giá niêm yết</th>
                      <th className="px-4 py-3.5">Thẻ dinh dưỡng AI</th>
                      <th className="px-4 py-3.5">Trạng thái</th>
                      <th className="px-6 py-3.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {pageItems.map((p) => (
                      <tr key={p.id} className="hover:bg-zinc-50/70 transition-colors">
                        <td className="px-6 py-3 font-mono text-xs text-zinc-500">{p.barcode}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-lg overflow-hidden border border-zinc-200/80 shrink-0">
                              <ProductImage
                                src={p.imageUrl}
                                alt={p.name}
                                categoryName={p.categoryName}
                                iconClassName="w-4 h-4"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-zinc-950 line-clamp-1">{p.name}</p>
                              {p.description && (
                                <p className="text-[11px] text-zinc-400 line-clamp-1">{p.description}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-500">{p.categoryName}</td>
                        <td className="px-4 py-3 text-xs text-zinc-500">{p.unit}</td>
                        <td className="px-4 py-3 text-right font-semibold text-zinc-950">
                          {formatVnd(p.basePrice)}
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-500">{p.nutritionTags || '—'}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              p.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500'
                            }`}
                          >
                            {p.isActive ? 'Đang bán' : 'Ngừng bán'}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right">
                          <button
                            onClick={() => openEditProd(p)}
                            className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 cursor-pointer"
                          >
                            Chỉnh sửa
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="px-6 py-3.5 border-t border-zinc-100 flex items-center justify-between text-xs">
                  <span className="text-zinc-400">
                    Trang {prodPage} / {totalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={prodPage === 1}
                      onClick={() => setProdPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-md border border-zinc-200 font-semibold text-zinc-600 hover:border-zinc-900 disabled:opacity-40 cursor-pointer"
                    >
                      Trước
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                      <button
                        key={page}
                        onClick={() => setProdPage(page)}
                        className={`w-7 h-7 rounded-md font-semibold cursor-pointer ${
                          prodPage === page
                            ? 'bg-zinc-950 text-white'
                            : 'border border-zinc-200 text-zinc-600 hover:border-zinc-900'
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                    <button
                      disabled={prodPage === totalPages}
                      onClick={() => setProdPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3 py-1.5 rounded-md border border-zinc-200 font-semibold text-zinc-600 hover:border-zinc-900 disabled:opacity-40 cursor-pointer"
                    >
                      Sau
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* SUBTAB 2: CATEGORIES */}
      {subTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={createCategory}
            className="lg:col-span-4 bg-white p-6 rounded-2xl border border-zinc-200/80 space-y-4 h-fit"
          >
            <h2 className="text-sm font-semibold text-zinc-950">Tạo nhóm ngành hàng</h2>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Tên danh mục</label>
              <input
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                placeholder="Thực phẩm đông lạnh"
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Mô tả</label>
              <input
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                placeholder="Mô tả ngắn..."
                className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
            >
              Lưu danh mục
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
                  <tr>
                    <th className="px-6 py-3.5">ID</th>
                    <th className="px-4 py-3.5">Tên nhóm ngành hàng</th>
                    <th className="px-4 py-3.5">Slug</th>
                    <th className="px-4 py-3.5">Mô tả</th>
                    <th className="px-4 py-3.5 text-center">Số SP</th>
                    <th className="px-6 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {categories.map((c) => {
                    const count = c.productCount ?? 0;
                    return (
                      <tr key={c.id} className="hover:bg-zinc-50/70 transition-colors">
                        <td className="px-6 py-3.5 font-mono text-xs text-zinc-400">#{c.id}</td>
                        <td className="px-4 py-3.5 font-medium text-zinc-950">{c.name}</td>
                        <td className="px-4 py-3.5 font-mono text-xs text-zinc-500">{c.slug}</td>
                        <td className="px-4 py-3.5 text-xs text-zinc-500">{c.description || '—'}</td>
                        <td className="px-4 py-3.5 text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-100 text-zinc-700">
                            {count}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setDeletingCat(c)}
                            title={
                              count > 0
                                ? `Nhóm đang có ${count} sản phẩm`
                                : `Xóa nhóm ${c.name}`
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                              count > 0
                                ? 'text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100'
                                : 'text-red-600 hover:text-red-700 hover:bg-red-50'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Xóa
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {categories.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-xs text-zinc-400">
                        Chưa có nhóm ngành hàng nào.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: BRANCH PRICING & AVAILABILITY (PAGINATED) */}
      {subTab === 'branch-pricing' && (() => {
        const qBranch = branchSearch.trim().toLowerCase();
        const filteredBranchCatalog = branchCatalog.filter((item) => {
          const matchesSearch =
            !qBranch ||
            item.name?.toLowerCase().includes(qBranch) ||
            item.barcode?.toLowerCase().includes(qBranch);
          const matchesCat =
            !branchFilterCat || String(item.categoryId) === branchFilterCat;
          return matchesSearch && matchesCat;
        });
        const bTotalPages = Math.max(1, Math.ceil(filteredBranchCatalog.length / PAGE_SIZE));
        const bPageItems = filteredBranchCatalog.slice((branchPage - 1) * PAGE_SIZE, branchPage * PAGE_SIZE);
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-medium text-zinc-500">Chọn cơ sở áp dụng:</span>
                <select
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(Number(e.target.value))}
                  className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-semibold text-zinc-900 outline-none"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
                <input
                  value={branchSearch}
                  onChange={(e) => {
                    setBranchSearch(e.target.value);
                    setBranchPage(1);
                  }}
                  placeholder="Tìm sản phẩm / mã vạch..."
                  className="h-9 w-48 px-3 rounded-lg bg-white border border-zinc-200 text-xs outline-none focus:border-zinc-900"
                />
                <select
                  value={branchFilterCat}
                  onChange={(e) => {
                    setBranchFilterCat(e.target.value);
                    setBranchPage(1);
                  }}
                  className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none"
                >
                  <option value="">Tất cả nhóm</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-xs text-zinc-400">
                Trang {branchPage} / {bTotalPages} ({filteredBranchCatalog.length} sản phẩm)
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
              <table className="w-full text-sm text-left">
                <thead className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider border-b border-zinc-100">
                  <tr>
                    <th className="px-6 py-3.5">Sản phẩm</th>
                    <th className="px-4 py-3.5 text-right">Giá gốc</th>
                    <th className="px-4 py-3.5 text-right">Giá tại chi nhánh</th>
                    <th className="px-4 py-3.5 text-right">Tồn kho</th>
                    <th className="px-4 py-3.5">Kinh doanh</th>
                    <th className="px-6 py-3.5 text-right">Cập nhật giá riêng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {bPageItems.map((item) => (
                    <tr key={item.productId} className="hover:bg-zinc-50/70">
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden border border-zinc-200/80 shrink-0">
                            <ProductImage
                              src={item.imageUrl}
                              alt={item.name}
                              categoryName={item.categoryName}
                              iconClassName="w-4 h-4"
                            />
                          </div>
                          <div>
                            <p className="font-medium text-zinc-950">{item.name}</p>
                            <p className="text-[11px] font-mono text-zinc-400">{item.barcode}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right text-zinc-500">{formatVnd(item.basePrice)}</td>
                      <td className="px-4 py-3.5 text-right font-semibold text-zinc-950">
                        {formatVnd(item.effectivePrice)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs">{item.totalStock}</td>
                      <td className="px-4 py-3.5">
                        <button
                          onClick={() =>
                            saveBranchProduct(
                              item.productId,
                              item.effectivePrice !== item.basePrice ? item.effectivePrice : null,
                              !item.isAvailable
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                            item.isAvailable ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500'
                          }`}
                        >
                          {item.isAvailable ? 'Đang mở bán' : 'Tạm ẩn'}
                        </button>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            placeholder={String(item.effectivePrice)}
                            value={priceDrafts[item.productId] ?? ''}
                            onChange={(e) =>
                              setPriceDrafts({ ...priceDrafts, [item.productId]: e.target.value })
                            }
                            className="w-24 px-2.5 py-1 border border-zinc-200 rounded-md text-xs text-right"
                          />
                          <button
                            onClick={() => {
                              const val = priceDrafts[item.productId];
                              saveBranchProduct(
                                item.productId,
                                val ? Number(val) : null,
                                item.isAvailable
                              );
                            }}
                            className="px-2.5 py-1 rounded-md bg-zinc-900 text-white text-xs font-medium cursor-pointer"
                          >
                            Lưu
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {bTotalPages > 1 && (
                <div className="px-6 py-3.5 border-t border-zinc-100 flex items-center justify-end gap-1.5 text-xs">
                  <button
                    disabled={branchPage === 1}
                    onClick={() => setBranchPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-md border border-zinc-200 font-semibold text-zinc-600 disabled:opacity-40 cursor-pointer"
                  >
                    Trước
                  </button>
                  {Array.from({ length: bTotalPages }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      onClick={() => setBranchPage(page)}
                      className={`w-7 h-7 rounded-md font-semibold cursor-pointer ${
                        branchPage === page
                          ? 'bg-zinc-950 text-white'
                          : 'border border-zinc-200 text-zinc-600'
                      }`}
                    >
                      {page}
                    </button>
                  ))}
                  <button
                    disabled={branchPage === bTotalPages}
                    onClick={() => setBranchPage((p) => Math.min(bTotalPages, p + 1))}
                    className="px-3 py-1.5 rounded-md border border-zinc-200 font-semibold text-zinc-600 disabled:opacity-40 cursor-pointer"
                  >
                    Sau
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Product Create/Edit Modal */}
      <AnimatePresence>
        {prodModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onSubmit={saveProduct}
              className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-zinc-950">
                {editingProd ? 'Chỉnh sửa sản phẩm gốc' : 'Thêm sản phẩm gốc'}
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Mã vạch EAN</label>
                  <input
                    value={prodForm.barcode}
                    disabled={!!editingProd}
                    onChange={(e) => setProdForm({ ...prodForm, barcode: e.target.value })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm font-mono disabled:bg-zinc-100"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Danh mục</label>
                  <select
                    value={prodForm.categoryId}
                    onChange={(e) => setProdForm({ ...prodForm, categoryId: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Tên sản phẩm</label>
                <input
                  value={prodForm.name}
                  onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Đơn vị tính</label>
                  <input
                    value={prodForm.unit}
                    onChange={(e) => setProdForm({ ...prodForm, unit: e.target.value })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">Giá niêm yết (VND)</label>
                  <input
                    type="number"
                    min={0}
                    value={prodForm.basePrice}
                    onChange={(e) => setProdForm({ ...prodForm, basePrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1.5">Ảnh sản phẩm</label>
                <div className="flex items-start gap-3">
                  <div className="w-16 h-16 rounded-xl overflow-hidden border border-zinc-200 shrink-0 relative">
                    <ProductImage
                      src={prodForm.imageUrl}
                      alt={prodForm.name || 'Xem trước ảnh'}
                      categoryName={categories.find((c) => c.id === Number(prodForm.categoryId))?.name}
                      iconClassName="w-5 h-5"
                    />
                  </div>
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        value={prodForm.imageUrl}
                        onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })}
                        placeholder="/images/products/ten-sp.jpg hoặc https://..."
                        className="flex-1 px-3 py-2 border border-zinc-200 rounded-lg text-xs"
                      />
                      {prodForm.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setProdForm({ ...prodForm, imageUrl: '' })}
                          title="Xóa ảnh"
                          className="p-2 rounded-lg border border-zinc-200 text-zinc-500 hover:text-zinc-900 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={imageFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handleUploadImage(file);
                          }
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        disabled={uploadingImage}
                        onClick={() => imageFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingImage ? 'Đang tải ảnh...' : 'Tải ảnh từ máy'}
                      </button>
                      <span className="text-[11px] text-zinc-400">JPG, PNG, WEBP ≤ 5MB</span>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Thẻ dinh dưỡng AI (cách nhau bởi dấu phẩy)
                </label>
                <input
                  value={prodForm.nutritionTags}
                  onChange={(e) => setProdForm({ ...prodForm, nutritionTags: e.target.value })}
                  placeholder="Eat Clean, Protein, Gia đình có trẻ nhỏ"
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Mô tả sản phẩm</label>
                <input
                  value={prodForm.description}
                  onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-lg text-sm"
                />
              </div>

              {editingProd && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodForm.isActive}
                    onChange={(e) => setProdForm({ ...prodForm, isActive: e.target.checked })}
                  />
                  Cho phép kinh doanh trên toàn chuỗi
                </label>
              )}

              <div className="pt-3 border-t border-zinc-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setProdModal(false)}
                  className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
                >
                  Lưu sản phẩm
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Category Delete Confirmation Modal */}
      <AnimatePresence>
        {deletingCat && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !deletingCatBusy && setDeletingCat(null)}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-md p-6 space-y-4"
            >
              {(deletingCat.productCount ?? 0) > 0 ? (
                <>
                  <h2 className="text-lg font-bold text-zinc-950">Không thể xóa nhóm ngành hàng</h2>
                  <p className="text-sm text-zinc-600 leading-relaxed">
                    Nhóm <span className="font-semibold text-zinc-950">"{deletingCat.name}"</span> hiện đang có{' '}
                    <span className="font-semibold text-zinc-950">{deletingCat.productCount}</span> sản phẩm. Vui lòng
                    chuyển các sản phẩm này sang nhóm ngành hàng khác trước khi xóa.
                  </p>
                  <div className="pt-3 border-t border-zinc-100 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDeletingCat(null)}
                      className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                    >
                      Đóng
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterCat(String(deletingCat.id));
                        setSubTab('products');
                        setDeletingCat(null);
                      }}
                      className="px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      Xem sản phẩm trong nhóm
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-lg font-bold text-zinc-950">Xác nhận xóa nhóm ngành hàng</h2>
                  <p className="text-sm text-zinc-600 leading-relaxed">
                    Bạn có chắc chắn muốn xóa vĩnh viễn nhóm{' '}
                    <span className="font-semibold text-zinc-950">"{deletingCat.name}"</span>{' '}
                    <span className="font-mono text-xs text-zinc-400">(#{deletingCat.id})</span>? Hành động này không
                    thể hoàn tác.
                  </p>
                  <div className="pt-3 border-t border-zinc-100 flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={deletingCatBusy}
                      onClick={() => setDeletingCat(null)}
                      className="px-4 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={deletingCatBusy}
                      onClick={confirmDeleteCategory}
                      className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {deletingCatBusy ? 'Đang xóa...' : 'Xóa danh mục'}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
