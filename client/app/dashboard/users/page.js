'use client';

import { useState, useEffect, useMemo } from 'react';
import api from '@/utils/api';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'react-toastify';
import LoadingSpinner from '@/component/LoadingSpinner';
import {
  FiUserPlus,
  FiUsers,
  FiMail,
  FiPhone,
  FiEdit2,
  FiTrash2,
  FiSearch,
  FiUpload,
  FiEye,
  FiEyeOff,
  FiShield,
  FiX,
  FiAlertTriangle,
} from 'react-icons/fi';

const ROLE_BADGE_STYLES = {
  Admin: 'bg-purple-100 text-purple-700 border-purple-200',
  Waiter: 'bg-blue-100 text-blue-700 border-blue-200',
  Reception: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  Kitchen: 'bg-amber-100 text-amber-800 border-amber-200',
};

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  role: 'Waiter',
  image: '',
  removeImage: false,
};

function UserFormModal({
  title,
  isEdit,
  formData,
  setFormData,
  preview,
  onFileChange,
  onClearImage,
  onSubmit,
  onClose,
  submitting,
  hasKitchenUser,
  editingIsKitchen,
}) {
  const [showPassword, setShowPassword] = useState(false);

  const displayedImage = preview || (!formData.removeImage ? formData.image : '');
  const kitchenOptionDisabled = hasKitchenUser && !editingIsKitchen;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-fade-in-up">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <h2 className="text-xl font-bold text-slate-800">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition"
            aria-label="Close modal"
          >
            <FiX size={20} />
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Optional Profile Image Upload */}
          <div className="flex items-center gap-4">
            <label className="cursor-pointer w-24 h-24 rounded-2xl bg-slate-100 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 hover:bg-slate-200/70 hover:border-slate-400 transition overflow-hidden flex-shrink-0">
              {displayedImage ? (
                <img
                  src={displayedImage}
                  alt="User preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <>
                  <FiUpload size={20} className="mb-1" />
                  <span className="text-[11px] font-semibold">Upload</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={onFileChange}
                className="hidden"
              />
            </label>

            <div className="flex-1">
              <p className="text-sm font-semibold text-slate-700">
                Profile Photo{' '}
                <span className="text-xs font-normal text-slate-400">(Optional)</span>
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                JPG, PNG, or WEBP. Leave empty if no photo is available.
              </p>
              {displayedImage && (
                <button
                  type="button"
                  onClick={onClearImage}
                  className="mt-2 text-xs font-semibold text-red-600 hover:text-red-700"
                >
                  Remove photo
                </button>
              )}
            </div>
          </div>

          {/* Full Name */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Aarav Sharma"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Email & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Email <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                required
                placeholder="waiter@teashop.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Phone Number <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                required
                placeholder="e.g. 9876543210"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Role & Password */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Role <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="Waiter">Waiter</option>
                <option value="Reception">Reception</option>
                <option value="Kitchen" disabled={kitchenOptionDisabled}>
                  Kitchen {kitchenOptionDisabled ? '(Already exists — max 1)' : '(Only 1 login)'}
                </option>
                <option value="Admin">Admin</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Password {isEdit ? <span className="text-xs font-normal text-slate-400">(Optional)</span> : <span className="text-red-500">*</span>}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required={!isEdit}
                  minLength={isEdit && !formData.password ? undefined : 6}
                  placeholder={isEdit ? 'Leave blank to keep' : 'Min 6 characters'}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-3.5 py-2.5 pr-10 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <FiEyeOff size={16} /> : <FiEye size={16} />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting && <LoadingSpinner className="w-4 h-4" />}
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [roleFilter, setRoleFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state
  const [modalMode, setModalMode] = useState(null); // 'add' | 'edit' | null
  const [editingUserId, setEditingUserId] = useState(null);
  const [editingUserOriginalRole, setEditingUserOriginalRole] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');

  // Delete confirmation state
  const [deletingUser, setDeletingUser] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchUsers = async () => {
    try {
      const { data } = await api.get('/users');
      setUsers(data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const openAddModal = () => {
    setModalMode('add');
    setEditingUserId(null);
    setEditingUserOriginalRole(null);
    setFormData(EMPTY_FORM);
    setImageFile(null);
    setImagePreview('');
  };

  const openEditModal = (userItem) => {
    setModalMode('edit');
    setEditingUserId(userItem._id);
    setEditingUserOriginalRole(userItem.role || 'Waiter');
    setFormData({
      name: userItem.name || '',
      email: userItem.email || '',
      phone: userItem.phone || '',
      password: '',
      role: userItem.role || 'Waiter',
      image: userItem.image || '',
      removeImage: false,
    });
    setImageFile(null);
    setImagePreview('');
  };

  const closeModal = () => {
    setModalMode(null);
    setEditingUserId(null);
    setEditingUserOriginalRole(null);
    setFormData(EMPTY_FORM);
    setImageFile(null);
    setImagePreview('');
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setFormData((prev) => ({ ...prev, removeImage: false }));
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsDataURL(file);
  };

  const handleClearImage = () => {
    setImageFile(null);
    setImagePreview('');
    setFormData((prev) => ({ ...prev, removeImage: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    const payload = new FormData();
    payload.append('name', formData.name.trim());
    payload.append('email', formData.email.trim());
    payload.append('phone', formData.phone.trim());
    payload.append('role', formData.role);
    if (formData.password) {
      payload.append('password', formData.password);
    }
    if (imageFile) {
      payload.append('image', imageFile);
    } else if (formData.removeImage) {
      payload.append('removeImage', 'true');
    }

    try {
      if (modalMode === 'add') {
        await api.post('/users', payload, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        toast.success(`${formData.role} account created successfully!`);
      } else if (modalMode === 'edit' && editingUserId) {
        await api.put(`/users/${editingUserId}`, payload, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        toast.success('User updated successfully!');
      }
      closeModal();
      await fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save user');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingUser) return;
    setDeleting(true);
    try {
      await api.delete(`/users/${deletingUser._id}`);
      toast.success('User deleted successfully!');
      setDeletingUser(null);
      await fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete user');
    } finally {
      setDeleting(false);
    }
  };

  const counts = useMemo(() => {
    const waiters = users.filter((u) => u.role === 'Waiter').length;
    const reception = users.filter((u) => u.role === 'Reception').length;
    const kitchen = users.filter((u) => u.role === 'Kitchen').length;
    const admins = users.filter((u) => u.role === 'Admin').length;
    return { total: users.length, waiters, reception, kitchen, admins };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = roleFilter === 'All' || u.role === roleFilter;
      const matchesQuery =
        !query ||
        u.name?.toLowerCase().includes(query) ||
        u.email?.toLowerCase().includes(query) ||
        u.phone?.toLowerCase().includes(query);
      return matchesRole && matchesQuery;
    });
  }, [users, roleFilter, searchQuery]);

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-800">User Management</h1>
          <p className="text-slate-500 mt-1">
            Add and manage waiters, receptionists, kitchen staff, and admins with login access.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
        >
          <FiUserPlus size={18} />
          Add New User
        </button>
      </header>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <FiUsers size={22} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-slate-400">Total Users</p>
            <p className="text-2xl font-bold text-slate-800">{counts.total}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <FiUsers size={22} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-slate-400">Waiters</p>
            <p className="text-2xl font-bold text-blue-600">{counts.waiters}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <FiUsers size={22} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-slate-400">Reception</p>
            <p className="text-2xl font-bold text-emerald-600">{counts.reception}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <FiUsers size={22} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-slate-400">Kitchen (Max 1)</p>
            <p className="text-2xl font-bold text-amber-600">{counts.kitchen} / 1</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <FiShield size={22} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-slate-400">Admins</p>
            <p className="text-2xl font-bold text-purple-600">{counts.admins}</p>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {['All', 'Waiter', 'Reception', 'Kitchen', 'Admin'].map((role) => (
            <button
              key={role}
              onClick={() => setRoleFilter(role)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                roleFilter === role
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {role === 'All'
                ? 'All Users'
                : role === 'Kitchen' || role === 'Reception'
                ? role
                : `${role}s`}
            </button>
          ))}
        </div>

        <div className="relative md:w-80">
          <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, or phone..."
            className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Users Grid */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500">
          Loading users...
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <p className="text-slate-500 mb-4">No users found matching your filters.</p>
          <button
            onClick={openAddModal}
            className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-2 transition"
          >
            <FiUserPlus /> Add First User
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredUsers.map((u) => {
            const isSelf = currentUser?.id === u._id;
            return (
              <div
                key={u._id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between hover:shadow-md transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {u.image ? (
                        <img
                          src={u.image}
                          alt={u.name}
                          className="w-14 h-14 rounded-full object-cover border border-slate-200 flex-shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-lg border border-slate-200 flex-shrink-0">
                          {u.name ? u.name.charAt(0).toUpperCase() : 'U'}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-800 text-lg truncate">
                          {u.name}
                          {isSelf && (
                            <span className="ml-2 text-xs font-medium text-slate-400">
                              (You)
                            </span>
                          )}
                        </h3>
                        <span
                          className={`inline-block mt-1 text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                            ROLE_BADGE_STYLES[u.role] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {u.role}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-sm text-slate-600">
                    <div className="flex items-center gap-2.5 truncate">
                      <FiMail className="text-slate-400 flex-shrink-0" />
                      <span className="truncate">{u.email}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <FiPhone className="text-slate-400 flex-shrink-0" />
                      <span>{u.phone || 'Not provided'}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    onClick={() => openEditModal(u)}
                    className="px-3.5 py-2 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg flex items-center gap-1.5 transition"
                  >
                    <FiEdit2 size={14} /> Edit
                  </button>
                  {!isSelf && (
                    <button
                      onClick={() => setDeletingUser(u)}
                      className="px-3.5 py-2 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg flex items-center gap-1.5 transition"
                    >
                      <FiTrash2 size={14} /> Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalMode && (
        <UserFormModal
          title={modalMode === 'add' ? 'Add New User' : `Edit ${formData.name || 'User'}`}
          isEdit={modalMode === 'edit'}
          formData={formData}
          setFormData={setFormData}
          preview={imagePreview}
          onFileChange={handleFileChange}
          onClearImage={handleClearImage}
          onSubmit={handleSubmit}
          onClose={closeModal}
          submitting={submitting}
          hasKitchenUser={counts.kitchen > 0}
          editingIsKitchen={modalMode === 'edit' && editingUserOriginalRole === 'Kitchen'}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deletingUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white p-7 rounded-2xl w-full max-w-md shadow-2xl text-center">
            <div className="w-16 h-16 bg-red-100 rounded-full mx-auto flex items-center justify-center mb-4">
              <FiAlertTriangle className="text-red-500 text-3xl" />
            </div>
            <h2 className="text-xl font-bold text-slate-800 mb-2">
              Delete {deletingUser.name}?
            </h2>
            <p className="text-sm text-slate-500 mb-6">
              This will permanently remove their {deletingUser.role} account and revoke login access.
            </p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => !deleting && setDeletingUser(null)}
                disabled={deleting}
                className="px-6 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-700 text-white transition inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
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
