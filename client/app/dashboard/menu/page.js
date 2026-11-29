'use client';

import { useState, useEffect, useMemo } from 'react';
import api from '@/utils/api';
import { toast } from 'react-toastify';
import LoadingSpinner from '@/component/LoadingSpinner';
import {
  Plus,
  Pencil,
  Trash2,
  Clock,
  Upload,
  Search,
  UtensilsCrossed,
  ChefHat,
  Coffee,
  IndianRupee,
  AlertTriangle,
  X,
  CheckCircle2,
  Image as ImageIcon,
} from 'lucide-react';

const READY_MADE_CATEGORIES = new Set(['Cold Drinks', 'Beer', 'Cigarette']);

const CATEGORIES = [
  'Tea',
  'Coffee',
  'Snacks',
  'Cold Drinks',
  'Juice',
  'Beer',
  'Cigarette',
  'Other',
];

function Modal({ children, onClose, title, subtitle }) {
  return (
    <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl border border-slate-200 overflow-hidden animate-fade-in-up max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            {subtitle && <p className="text-xs text-slate-300 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

function ItemForm({
  isEdit = false,
  item,
  setItem,
  onCancel,
  handleSubmit,
  handleFileChange,
  preview,
  loading,
}) {
  const itemType = item.itemType || 'Kitchen';
  const [typeManuallySet, setTypeManuallySet] = useState(false);

  const selectType = (nextType) => {
    setTypeManuallySet(true);
    setItem({
      ...item,
      itemType: nextType,
      estimatedCookingTime:
        nextType === 'Ready-Made'
          ? '0'
          : !item.estimatedCookingTime ||
            item.estimatedCookingTime === '0' ||
            item.estimatedCookingTime === 0
          ? '5'
          : item.estimatedCookingTime,
    });
  };

  const handleCategoryChange = (e) => {
    const nextCategory = e.target.value;
    if (!isEdit && !typeManuallySet) {
      const autoType = READY_MADE_CATEGORIES.has(nextCategory) ? 'Ready-Made' : 'Kitchen';
      setItem({
        ...item,
        category: nextCategory,
        itemType: autoType,
        estimatedCookingTime:
          autoType === 'Ready-Made'
            ? '0'
            : !item.estimatedCookingTime ||
              item.estimatedCookingTime === '0' ||
              item.estimatedCookingTime === 0
            ? '5'
            : item.estimatedCookingTime,
      });
      return;
    }
    setItem({ ...item, category: nextCategory });
  };

  const displayImage = preview || (isEdit ? item.image : '');

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Image + Name/Price Row */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
        {/* Image Uploader */}
        <div className="sm:col-span-5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
            {isEdit ? 'Item Photo' : 'Item Photo *'}
          </label>
          <label className="group relative cursor-pointer w-full h-36 bg-slate-50 border-2 border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/30 rounded-2xl flex flex-col items-center justify-center text-slate-400 transition overflow-hidden">
            {displayImage ? (
              <>
                <img
                  src={displayImage}
                  alt="Preview"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-slate-900/50 opacity-0 group-hover:opacity-100 transition flex flex-col items-center justify-center text-white text-xs font-semibold gap-1">
                  <Upload className="w-4 h-4" />
                  Change Photo
                </div>
              </>
            ) : (
              <div className="text-center px-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-500 flex items-center justify-center mx-auto mb-2 group-hover:text-emerald-600 group-hover:border-emerald-200 transition">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <span className="block text-xs font-semibold text-slate-600">
                  Upload image
                </span>
                <span className="block text-[11px] text-slate-400 mt-0.5">
                  JPG, PNG, WEBP
                </span>
              </div>
            )}
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>

        {/* Name & Price */}
        <div className="sm:col-span-7 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Item Name *
            </label>
            <input
              type="text"
              placeholder="e.g., Masala Chai, Paneer Roll"
              required
              value={item.name}
              onChange={(e) => setItem({ ...item, name: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Price (₹, Tax Included) *
            </label>
            <div className="relative">
              <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                min="0"
                step="any"
                placeholder="0.00"
                required
                value={item.price}
                onChange={(e) => setItem({ ...item, price: e.target.value })}
                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 transition"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Item Type Segmented Cards */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
          Preparation Flow
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => selectType('Kitchen')}
            className={`p-3.5 rounded-2xl border text-left transition flex items-start gap-3 ${
              itemType === 'Kitchen'
                ? 'border-orange-500 bg-orange-50/70 ring-1 ring-orange-200'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div
              className={`p-2 rounded-xl shrink-0 ${
                itemType === 'Kitchen'
                  ? 'bg-orange-500 text-white'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <ChefHat className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Kitchen Item</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Sent to Kitchen Display (KDS)
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectType('Ready-Made')}
            className={`p-3.5 rounded-2xl border text-left transition flex items-start gap-3 ${
              itemType === 'Ready-Made'
                ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-200'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div
              className={`p-2 rounded-xl shrink-0 ${
                itemType === 'Ready-Made'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Coffee className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Ready-Made</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Direct counter / waiter pickup
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Category & Prep Time */}
      <div className={`grid grid-cols-1 ${itemType === 'Kitchen' ? 'sm:grid-cols-2' : ''} gap-4`}>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
            Category
          </label>
          <select
            value={item.category}
            onChange={handleCategoryChange}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 transition"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {itemType === 'Kitchen' && (
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Est. Prep Time (mins) *
            </label>
            <div className="relative">
              <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                min="1"
                placeholder="5"
                required
                value={item.estimatedCookingTime}
                onChange={(e) =>
                  setItem({ ...item, estimatedCookingTime: e.target.value })
                }
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 transition"
              />
            </div>
          </div>
        )}
      </div>

      {/* Description */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
          Description
        </label>
        <textarea
          placeholder="Short description of ingredients, portion size, or serving style..."
          rows={3}
          value={item.description}
          onChange={(e) => setItem({ ...item, description: e.target.value })}
          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 transition resize-none"
        />
      </div>

      {/* Footer Buttons */}
      <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="px-5 py-2.5 text-slate-600 text-sm font-semibold hover:bg-slate-100 rounded-xl transition disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2.5 bg-slate-900 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <LoadingSpinner className="w-4 h-4" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )}
          {loading ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Menu Item'}
        </button>
      </div>
    </form>
  );
}

export default function MenuPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  // UI-only filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedType, setSelectedType] = useState('All');

  // Add Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newItem, setNewItem] = useState({
    name: '',
    price: '',
    category: 'Tea',
    itemType: 'Kitchen',
    description: '',
    estimatedCookingTime: '5',
  });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');

  // Edit Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [editImageFile, setEditImageFile] = useState(null);
  const [editImagePreview, setEditImagePreview] = useState('');

  // Delete Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api
      .get('/menu')
      .then((res) => setItems(res.data))
      .catch(() => toast.error('Failed to load menu items.'))
      .finally(() => setInitialLoading(false));
  }, [refreshKey]);

  const handleFileChange = (e, type) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (type === 'add') {
        setImageFile(file);
        setImagePreview(reader.result);
      } else if (type === 'edit') {
        setEditImageFile(file);
        setEditImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const clearAddModal = () => {
    setShowAddModal(false);
    setNewItem({
      name: '',
      price: '',
      category: 'Tea',
      itemType: 'Kitchen',
      description: '',
      estimatedCookingTime: '5',
    });
    setImageFile(null);
    setImagePreview('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!imageFile) return toast.warn('Please select an image for the new item.');

    setLoading(true);
    const formData = new FormData();
    Object.keys(newItem).forEach((key) => formData.append(key, newItem[key]));
    formData.append('image', imageFile);

    try {
      await api.post('/menu', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Item added successfully!');
      clearAddModal();
      setRefreshKey((old) => old + 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add item');
    }
    setLoading(false);
  };

  const handleDeleteClick = (id) => {
    setDeletingItemId(id);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!deletingItemId) return;
    setDeleting(true);
    try {
      await api.delete(`/menu/${deletingItemId}`);
      toast.success('Item deleted successfully!');
      setShowDeleteModal(false);
      setDeletingItemId(null);
      setRefreshKey((old) => old + 1);
    } catch {
      toast.error('Failed to delete item');
    } finally {
      setDeleting(false);
    }
  };

  const handleEditClick = (item) => {
    setEditingItem({ ...item, itemType: item.itemType || 'Kitchen' });
    setShowEditModal(true);
    setEditImageFile(null);
    setEditImagePreview('');
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingItem) return;

    setLoading(true);
    const formData = new FormData();
    formData.append('name', editingItem.name ?? '');
    formData.append('description', editingItem.description ?? '');
    formData.append('price', editingItem.price ?? '');
    formData.append('category', editingItem.category ?? 'Tea');
    formData.append('itemType', editingItem.itemType || 'Kitchen');
    formData.append('estimatedCookingTime', editingItem.estimatedCookingTime ?? '5');
    if (editImageFile) {
      formData.append('image', editImageFile);
    }

    try {
      await api.put(`/menu/${editingItem._id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Item updated successfully!');
      setShowEditModal(false);
      setEditingItem(null);
      setRefreshKey((old) => old + 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update item');
    }
    setLoading(false);
  };

  const counts = useMemo(() => {
    let kitchen = 0;
    let readyMade = 0;
    for (const it of items) {
      if (it.itemType === 'Ready-Made') readyMade += 1;
      else kitchen += 1;
    }
    return { total: items.length, kitchen, readyMade };
  }, [items]);

  const availableCategories = useMemo(() => {
    const present = new Set(items.map((it) => it.category).filter(Boolean));
    return ['All', ...CATEGORIES.filter((c) => present.has(c)), ...Array.from(present).filter((c) => !CATEGORIES.includes(c))];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      const type = it.itemType === 'Ready-Made' ? 'Ready-Made' : 'Kitchen';
      const matchesType = selectedType === 'All' || type === selectedType;
      const matchesCat = selectedCategory === 'All' || it.category === selectedCategory;
      const matchesQuery =
        !q ||
        it.name?.toLowerCase().includes(q) ||
        it.description?.toLowerCase().includes(q);
      return matchesType && matchesCat && matchesQuery;
    });
  }, [items, selectedType, selectedCategory, searchQuery]);

  const deletingItem = useMemo(
    () => items.find((it) => it._id === deletingItemId) || null,
    [items, deletingItemId]
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Hero Header */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 shadow-lg">
        <div className="absolute -right-16 -top-16 w-60 h-60 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-emerald-300 mb-3">
              <UtensilsCrossed className="w-3.5 h-3.5" />
              Menu Catalog
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Menu Management</h1>
            <p className="text-slate-300 text-sm mt-1">
              Curate teas, snacks, and counter items with pricing and prep times.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs">
              <span className="text-slate-300">Total</span>{' '}
              <span className="font-bold text-white ml-1">{counts.total}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-orange-500/20 border border-orange-400/30 text-xs">
              <span className="text-orange-200">Kitchen</span>{' '}
              <span className="font-bold text-orange-300 ml-1">{counts.kitchen}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-xs">
              <span className="text-indigo-200">Ready-Made</span>{' '}
              <span className="font-bold text-indigo-300 ml-1">{counts.readyMade}</span>
            </div>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              Add New Item
            </button>
          </div>
        </div>
      </section>

      {/* Filters & Search */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'All', label: `All (${counts.total})` },
              { key: 'Kitchen', label: `Kitchen (${counts.kitchen})` },
              { key: 'Ready-Made', label: `Ready-Made (${counts.readyMade})` },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSelectedType(t.key)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  selectedType === t.key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search menu items..."
              className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {availableCategories.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pt-1 border-t border-slate-100">
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  selectedCategory === cat
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Menu Grid */}
      {initialLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3">
            <UtensilsCrossed className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            {items.length === 0 ? 'Your menu is empty' : 'No menu items match your filters'}
          </h3>
          <p className="text-xs text-slate-500 mt-1 mb-5 max-w-sm mx-auto">
            {items.length === 0
              ? 'Add your signature teas, coffees, snacks, and beverages to get started.'
              : 'Try clearing the search query or switching category/type filters.'}
          </p>
          {items.length === 0 && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              Add First Item
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredItems.map((item) => {
            const isReadyMade = item.itemType === 'Ready-Made';
            return (
              <div
                key={item._id}
                className="bg-white rounded-2xl shadow-xs border border-slate-200/90 overflow-hidden group transition-all duration-200 hover:shadow-md hover:border-emerald-300 flex flex-col"
              >
                <div className="relative h-44 bg-slate-100 overflow-hidden">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-slate-900/50 to-transparent pointer-events-none" />

                  <span
                    className={`absolute top-3 left-3 inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-xs ${
                      isReadyMade
                        ? 'bg-indigo-600 text-white'
                        : 'bg-orange-500 text-white'
                    }`}
                  >
                    {isReadyMade ? (
                      <Coffee className="w-3 h-3" />
                    ) : (
                      <ChefHat className="w-3 h-3" />
                    )}
                    {isReadyMade ? 'Ready-Made' : 'Kitchen'}
                  </span>

                  <div className="absolute top-3 right-3 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleEditClick(item)}
                      className="bg-white/90 backdrop-blur-xs p-2 rounded-xl text-slate-700 hover:text-emerald-700 hover:bg-white shadow-xs transition"
                      aria-label={`Edit ${item.name}`}
                      title="Edit item"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteClick(item._id)}
                      className="bg-white/90 backdrop-blur-xs p-2 rounded-xl text-slate-700 hover:text-rose-600 hover:bg-white shadow-xs transition"
                      aria-label={`Delete ${item.name}`}
                      title="Delete item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start gap-2">
                      <h3 className="font-bold text-base text-slate-900 leading-snug">
                        {item.name}
                      </h3>
                      <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-2.5 py-1 rounded-lg shrink-0">
                        ₹{item.price}
                      </span>
                    </div>
                    <p className="text-slate-500 text-xs mt-2 line-clamp-2 min-h-[2rem]">
                      {item.description || 'No description provided.'}
                    </p>
                  </div>

                  <div className="flex justify-between items-center mt-4 pt-3 border-t border-slate-100">
                    <span className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {isReadyMade
                        ? 'Counter pickup'
                        : `${item.estimatedCookingTime} mins`}
                    </span>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 bg-slate-100 text-slate-700 rounded-md">
                      {item.category}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Item Modal */}
      {showAddModal && (
        <Modal
          onClose={clearAddModal}
          title="Add New Menu Item"
          subtitle="Upload a photo, choose preparation flow, and set pricing."
        >
          <ItemForm
            item={newItem}
            setItem={setNewItem}
            onCancel={clearAddModal}
            handleSubmit={handleSubmit}
            handleFileChange={(e) => handleFileChange(e, 'add')}
            preview={imagePreview}
            loading={loading}
          />
        </Modal>
      )}

      {/* Edit Item Modal */}
      {showEditModal && editingItem && (
        <Modal
          onClose={() => setShowEditModal(false)}
          title={`Edit "${editingItem.name}"`}
          subtitle="Update menu details, pricing, or replace the photo."
        >
          <ItemForm
            isEdit
            item={editingItem}
            setItem={setEditingItem}
            onCancel={() => setShowEditModal(false)}
            handleSubmit={handleUpdate}
            handleFileChange={(e) => handleFileChange(e, 'edit')}
            preview={editImagePreview}
            loading={loading}
          />
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 sm:p-7 rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 text-center animate-fade-in-up">
            <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-2xl mx-auto flex items-center justify-center mb-4">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Delete {deletingItem ? `"${deletingItem.name}"` : 'Item'}?
            </h2>
            <p className="text-sm text-slate-500 mt-2 mb-6">
              This action is permanent and will remove the item from your active menu.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => !deleting && setShowDeleteModal(false)}
                disabled={deleting}
                className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="flex-1 px-4 py-2.5 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700 transition inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deleting && <LoadingSpinner className="w-4 h-4" />}
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
