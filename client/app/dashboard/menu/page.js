'use client';
import { useState, useEffect } from 'react';
import api from '@/utils/api';
import { FaTrash, FaPlus, FaClock, FaEdit, FaExclamationTriangle, FaUpload } from 'react-icons/fa';
import { toast } from 'react-toastify';

const AnimationStyles = () => (
  <style>{`
    @keyframes fade-in-up {
      from {
        opacity: 0;
        transform: translateY(20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    .animate-fade-in-up {
      animation: fade-in-up 0.3s ease-out forwards;
    }
  `}</style>
);

const Modal = ({ children, onClose, title }) => (
  <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-opacity duration-300">
    <div className="bg-white p-6 md:p-8 rounded-2xl w-full max-w-lg shadow-2xl animate-fade-in-up relative">
      <h2 className="text-2xl font-bold mb-6 text-gray-800">{title}</h2>
      <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 text-3xl leading-none">&times;</button>
      {children}
    </div>
  </div>
);

const READY_MADE_CATEGORIES = new Set(['Cold Drinks', 'Beer', 'Cigarette']);

const ItemForm = ({ isEdit = false, item, setItem, handleSubmit, handleFileChange, preview, loading }) => {
  const itemType = item.itemType || 'Kitchen';
  const [typeManuallySet, setTypeManuallySet] = useState(false);

  const handleTypeChange = (e) => {
    const nextType = e.target.value;
    setTypeManuallySet(true);
    setItem({
      ...item,
      itemType: nextType,
      estimatedCookingTime:
        nextType === 'Ready-Made'
          ? '0'
          : (!item.estimatedCookingTime || item.estimatedCookingTime === '0' || item.estimatedCookingTime === 0
              ? '5'
              : item.estimatedCookingTime),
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
            : (!item.estimatedCookingTime || item.estimatedCookingTime === '0' || item.estimatedCookingTime === 0
                ? '5'
                : item.estimatedCookingTime),
      });
      return;
    }
    setItem({ ...item, category: nextCategory });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Image Uploader */}
        <div className="sm:w-1/3">
          <label className="block text-sm font-bold text-gray-700 mb-1">{isEdit ? 'Change Image' : 'Item Image'}</label>
          <label className="cursor-pointer w-full h-32 bg-gray-100 border-2 border-dashed rounded-lg flex flex-col items-center justify-center text-gray-400 hover:bg-gray-200 hover:border-gray-400 transition-colors">
            {preview ? (
              <img src={preview} alt="Preview" className="w-full h-full object-cover rounded-lg"/>
            ) : isEdit && item.image ? (
              <img src={item.image} alt="Current" className="w-full h-full object-cover rounded-lg"/>
            ) : (
              <>
                <FaUpload className="text-2xl mb-1"/>
                <span className="text-xs font-semibold">Click to upload</span>
              </>
            )}
            <input type="file" accept="image/*" onChange={handleFileChange} className="hidden"/>
          </label>
        </div>
        {/* Basic Info */}
        <div className="sm:w-2/3 space-y-4">
          <input type="text" placeholder="Item Name" required className="p-3 border rounded-lg w-full focus:ring-2 focus:ring-blue-500" value={item.name} onChange={e => setItem({...item, name: e.target.value})} />
          <input type="number" placeholder="Price (₹, tax included)" required className="p-3 border rounded-lg w-full focus:ring-2 focus:ring-blue-500" value={item.price} onChange={e => setItem({...item, price: e.target.value})} />
        </div>
      </div>

      {/* Item Type Dropdown */}
      <div>
        <label className="block text-sm font-bold text-gray-700 mb-1">Item Type</label>
        <select
          className="p-3 border rounded-lg w-full focus:ring-2 focus:ring-blue-500 bg-white"
          value={itemType}
          onChange={handleTypeChange}
        >
          <option value="Kitchen">Kitchen Item (Cooked in kitchen / KDS)</option>
          <option value="Ready-Made">Ready-Made Item (Counter / Reception pickup - Waiter tab)</option>
        </select>
      </div>
      
      <div className={`grid grid-cols-1 ${itemType === 'Kitchen' ? 'sm:grid-cols-2' : ''} gap-4`}>
        <select className="p-3 border rounded-lg w-full focus:ring-2 focus:ring-blue-500" value={item.category} onChange={handleCategoryChange}>
          <option>Tea</option>
          <option>Coffee</option>
          <option>Snacks</option>
          <option>Cold Drinks</option>
          <option>Juice</option>
          <option>Beer</option>
          <option>Cigarette</option>
          <option>Other</option>
        </select>
        {itemType === 'Kitchen' && (
          <input type="number" placeholder="Est. Time (mins)" required className="p-3 border rounded-lg w-full focus:ring-2 focus:ring-blue-500" value={item.estimatedCookingTime} onChange={e => setItem({...item, estimatedCookingTime: e.target.value})} />
        )}
      </div>

      <textarea placeholder="Description" rows="3" className="p-3 border rounded-lg w-full focus:ring-2 focus:ring-blue-500" value={item.description} onChange={e => setItem({...item, description: e.target.value})}></textarea>
      
      <div className="flex justify-end gap-3 pt-4">
        <button type="button" onClick={isEdit ? () => setItem(null) : () => setItem('close')} className="px-6 py-2 text-gray-600 font-semibold hover:bg-gray-100 rounded-lg transition-colors">Cancel</button>
        <button type="submit" disabled={loading} className={`px-8 py-2 text-white rounded-lg font-bold transition-colors disabled:opacity-50 ${isEdit ? 'bg-blue-600 hover:bg-blue-700' : 'bg-green-600 hover:bg-green-700'}`}>
          {loading ? 'Saving...' : (isEdit ? 'Save Changes' : 'Add Item')}
        </button>
      </div>
    </form>
  );
};


// --- MAIN PAGE COMPONENT ---
export default function MenuPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Add Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newItem, setNewItem] = useState({ name: '', price: '', category: 'Tea', itemType: 'Kitchen', description: '', estimatedCookingTime: '5' });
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

  useEffect(() => {
    api.get('/menu')
      .then(res => setItems(res.data))
      .catch(err => toast.error("Failed to load menu items."));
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
    setNewItem({ name: '', price: '', category: 'Tea', itemType: 'Kitchen', description: '', estimatedCookingTime: '5' });
    setImageFile(null);
    setImagePreview('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!imageFile) return toast.warn("Please select an image for the new item.");
    
    setLoading(true);
    const formData = new FormData();
    Object.keys(newItem).forEach(key => formData.append(key, newItem[key]));
    formData.append('image', imageFile);

    try {
      await api.post('/menu', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success("Item added successfully!");
      clearAddModal();
      setRefreshKey(old => old + 1);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add item");
    }
    setLoading(false);
  };
  
  const handleDeleteClick = (id) => {
    setDeletingItemId(id);
    setShowDeleteModal(true);
  };
  
  const confirmDelete = async () => {
    if(!deletingItemId) return;
    try {
      await api.delete(`/menu/${deletingItemId}`);
      toast.success("Item deleted successfully!");
      setRefreshKey(old => old + 1);
    } catch (err) {
      toast.error("Failed to delete item");
    }
    setShowDeleteModal(false);
    setDeletingItemId(null);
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
      await api.put(`/menu/${editingItem._id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success("Item updated successfully!");
      setShowEditModal(false);
      setEditingItem(null);
      setRefreshKey(old => old + 1);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update item");
    }
    setLoading(false);
  };

  return (
    <>
      <AnimationStyles />
      <div className="p-4 md:p-8  min-h-screen">
        <div className="w-full mx-auto">
          <header className="flex flex-col md:flex-row justify-between items-center mb-10">
            <div>
              <h1 className="text-4xl font-bold text-gray-800">Menu Management</h1>
              <p className="text-gray-500 mt-1">Manage your culinary offerings and delight your customers.</p>
            </div>
            <button 
              onClick={() => setShowAddModal(true)}
              className="mt-4 md:mt-0 bg-gradient-to-r from-green-500 to-green-600 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 hover:from-green-600 hover:to-green-700 transition-all transform hover:scale-105 shadow-md"
            >
              <FaPlus /> Add New Item
            </button>
          </header>

          {/* Menu Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {items.map(item => (
              <div key={item._id} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden group transition-all duration-300 hover:shadow-xl hover:border-green-400 transform hover:-translate-y-1">
                <div className="relative">
                  <img src={item.image} alt={item.name} className="w-full h-48 object-cover" />
                  <span
                    className={`absolute top-3 left-3 text-[11px] font-bold px-2.5 py-1 rounded-full shadow-sm ${
                      item.itemType === 'Ready-Made'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-orange-500 text-white'
                    }`}
                  >
                    {item.itemType === 'Ready-Made' ? 'Ready-Made' : 'Kitchen'}
                  </span>
                  <div className="absolute top-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <button onClick={() => handleEditClick(item)} className="bg-white/80 backdrop-blur-sm p-2 rounded-full text-blue-600 hover:bg-blue-100 transition-colors" aria-label="Edit"><FaEdit /></button>
                    <button onClick={() => handleDeleteClick(item._id)} className="bg-white/80 backdrop-blur-sm p-2 rounded-full text-red-600 hover:bg-red-100 transition-colors" aria-label="Delete"><FaTrash /></button>
                  </div>
                </div>
                <div className="p-5">
                  <div className="flex justify-between items-start">
                    <h3 className="font-bold text-lg text-gray-800">{item.name}</h3>
                    <span className="bg-green-100 text-green-800 text-sm font-bold px-3 py-1 rounded-full">
                      ₹{item.price}
                    </span>
                  </div>
                  <p className="text-gray-500 text-sm mt-2 h-10 overflow-hidden">{item.description}</p>
                  <div className="flex justify-between items-center mt-4 pt-4 border-t border-gray-100">
                    <span className="text-xs text-gray-400 font-semibold flex items-center gap-1.5">
                      <FaClock /> {item.itemType === 'Ready-Made' ? 'Counter pickup' : `${item.estimatedCookingTime} mins`}
                    </span>
                    <span className="text-xs font-semibold px-2 py-1 bg-gray-100 text-gray-600 rounded-full">{item.category}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Add Item Modal */}
        {showAddModal && (
          <Modal
            onClose={clearAddModal}
            title="Add New Menu Item"
          >
            <ItemForm 
              item={newItem}
              setItem={(val) => val === 'close' ? clearAddModal() : setNewItem(val)}
              handleSubmit={handleSubmit}
              handleFileChange={(e) => handleFileChange(e, 'add')}
              preview={imagePreview}
              loading={loading}
            />
          </Modal>
        )}

        {/* Edit Item Modal */}
        {showEditModal && editingItem && (
          <Modal onClose={() => setShowEditModal(false)} title={`Edit '${editingItem.name}'`}>
            <ItemForm
              isEdit
              item={editingItem}
              setItem={(val) => val === null ? setShowEditModal(false) : setEditingItem(val)}
              handleSubmit={handleUpdate}
              handleFileChange={(e) => handleFileChange(e, 'edit')}
              preview={editImagePreview}
              loading={loading}
            />
          </Modal>
        )}

        {/* Delete Confirmation Modal */}
        {showDeleteModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-opacity duration-300">
            <div className="bg-white p-8 rounded-2xl w-full max-w-md shadow-2xl text-center animate-fade-in-up">
              <div className="w-20 h-20 bg-red-100 rounded-full mx-auto flex items-center justify-center mb-6">
                <FaExclamationTriangle className="text-red-500 text-4xl" />
              </div>
              <h2 className="text-2xl font-bold mb-2 text-gray-800">Delete Item?</h2>
              <p className="text-gray-500 mb-8">This action is permanent. Once deleted, this item cannot be recovered.</p>
              <div className="flex justify-center gap-4">
                <button onClick={() => setShowDeleteModal(false)} className="px-8 py-3 rounded-lg text-gray-600 font-semibold hover:bg-gray-100 transition-colors">Cancel</button>
                <button onClick={confirmDelete} className="px-8 py-3 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition-colors">Confirm Delete</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}