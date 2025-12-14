'use client';

import { useEffect, useState } from 'react';
import api from '@/utils/api';
import {
  FaTrash,
  FaQrcode,
  FaEdit,
  FaUnlock,
  FaLock,
  FaPlus,
  FaExclamationTriangle,
} from 'react-icons/fa';
import { toast } from 'react-toastify';

export default function TablesPage() {
  const [tables, setTables] = useState([]);
  const [newTableName, setNewTableName] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Edit modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingTable, setEditingTable] = useState(null);

  // Delete modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingTableId, setDeletingTableId] = useState(null);

  // ===============================
  // FETCH TABLES
  // ===============================
  useEffect(() => {
    const loadTables = async () => {
      try {
        const { data } = await api.get('/tables');
        setTables(data);
      } catch (err) {
        toast.error('Failed to load tables');
      }
    };
    loadTables();
  }, [refreshKey]);

  // ===============================
  // ADD TABLE
  // ===============================
  const addTable = async (e) => {
    e.preventDefault();
    if (!newTableName.trim()) return;

    setLoading(true);
    try {
      await api.post('/tables', { name: newTableName });
      toast.success('Table added successfully!');
      setNewTableName('');
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error adding table');
    }
    setLoading(false);
  };

  // ===============================
  // DELETE TABLE
  // ===============================
  const handleDeleteClick = (id) => {
    setDeletingTableId(id);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!deletingTableId) return;

    try {
      await api.delete(`/tables/${deletingTableId}`);
      toast.success('Table deleted successfully!');
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Failed to delete table');
    }
    setShowDeleteModal(false);
    setDeletingTableId(null);
  };

  // ===============================
  // EDIT TABLE
  // ===============================
  const handleEditClick = (table) => {
    setEditingTable(table);
    setShowEditModal(true);
  };

  const saveTable = async (e) => {
    e.preventDefault();
    if (!editingTable?.name.trim()) return;

    setLoading(true);
    try {
      await api.put(`/tables/${editingTable._id}`, {
        name: editingTable.name,
      });
      toast.success('Table updated successfully!');
      setShowEditModal(false);
      setEditingTable(null);
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Failed to update table');
    }
    setLoading(false);
  };

  // ===============================
  // STATUS CHANGE
  // ===============================
  const updateStatus = async (id, status) => {
    try {
      await api.put(`/tables/${id}`, { status });
      toast.success(`Table marked as ${status}`);
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Failed to update status');
    }
  };

  // ===============================
  // UI
  // ===============================
  return (
    <div className="p-4 md:p-8 bg-gray-50 min-h-screen">
      <div className="">
        <header className="mb-10">
          <h1 className="text-4xl font-bold text-gray-800">
            Table Management
          </h1>
          <p className="text-gray-500 mt-1">
            Add, edit, and manage your restaurant tables with ease.
          </p>
        </header>

        {/* ADD TABLE */}
        <form
          onSubmit={addTable}
          className="bg-white p-6 rounded-2xl shadow-md border border-gray-200 mb-10"
        >
          <div className="flex flex-col md:flex-row gap-4 items-center">
            <div className="flex-1 w-full">
              <label htmlFor="newTableName" className="sr-only">
                New Table Name
              </label>
              <input
                id="newTableName"
                value={newTableName}
                onChange={(e) => setNewTableName(e.target.value)}
                placeholder="e.g., Patio Table 1"
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
              />
            </div>
            <button
              disabled={loading}
              className="w-full md:w-auto bg-gradient-to-r from-blue-500 to-blue-600 text-white px-8 py-3 rounded-lg font-bold flex items-center justify-center gap-2 hover:from-blue-600 hover:to-blue-700 transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FaPlus />
              {loading ? 'Adding...' : 'Add Table'}
            </button>
          </div>
        </form>

        {/* TABLE GRID */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {tables.map((table) => (
            <div
              key={table._id}
              className="group relative bg-white p-6 rounded-2xl shadow-sm border border-gray-200 transition-all duration-300 hover:shadow-lg hover:border-blue-400"
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-bold text-xl text-gray-800">{table.name}</h3>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full mt-2 inline-block ${
                      table.status === 'Blocked'
                        ? 'bg-red-100 text-red-700'
                        : table.status === 'Clean'
                        ? 'bg-green-100 text-green-700'
                        : table.status === 'Dirty'
                        ? 'bg-yellow-100 text-yellow-700'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {table.status}
                  </span>
                </div>
                <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                  <button
                    onClick={() => handleEditClick(table)}
                    className="p-2 bg-gray-100 rounded-full hover:bg-blue-200 text-gray-600 hover:text-blue-600 transition-colors"
                    aria-label="Edit"
                  >
                    <FaEdit />
                  </button>
                  <button
                    onClick={() => handleDeleteClick(table._id)}
                    className="p-2 bg-gray-100 rounded-full hover:bg-red-200 text-gray-600 hover:text-red-600 transition-colors"
                    aria-label="Delete"
                  >
                    <FaTrash />
                  </button>
                </div>
              </div>

              {/* STATUS CONTROLS */}
              <div className="mt-6 pt-4 border-t border-gray-200">
                {table.status === 'Blocked' && (
                  <button
                    onClick={() => updateStatus(table._id, 'Clean')}
                    className="w-full bg-green-500 text-white py-2.5 rounded-lg flex items-center justify-center gap-2 hover:bg-green-600 transition-colors font-semibold"
                  >
                    <FaUnlock /> Unblock Table
                  </button>
                )}

                {table.status !== 'Blocked' && (
                  <button
                    onClick={() => updateStatus(table._id, 'Blocked')}
                    className="w-full bg-gray-700 text-white py-2.5 rounded-lg flex items-center justify-center gap-2 hover:bg-gray-800 transition-colors font-semibold"
                  >
                    <FaLock /> Block Table
                  </button>
                )}
                <button className="w-full mt-2 bg-gray-100 text-gray-600 py-2.5 rounded-lg flex items-center justify-center gap-2 hover:bg-gray-200 transition-colors font-semibold">
                  <FaQrcode /> Show QR Code
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* EDIT MODAL */}
      {showEditModal && editingTable && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-opacity duration-300">
          <div className="bg-white p-8 rounded-2xl w-full max-w-md shadow-2xl animate-fade-in-up">
            <h2 className="text-2xl font-bold mb-6 text-gray-800">Edit Table Name</h2>
            <form onSubmit={saveTable}>
              <input
                value={editingTable.name}
                onChange={(e) =>
                  setEditingTable({ ...editingTable, name: e.target.value })
                }
                className="w-full p-4 border border-gray-300 rounded-lg text-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <div className="flex justify-end gap-4 mt-8">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-6 py-2 rounded-lg text-gray-600 font-semibold hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-8 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  {loading ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-opacity duration-300">
          <div className="bg-white p-8 rounded-2xl w-full max-w-md shadow-2xl text-center animate-fade-in-up">
            <div className="w-20 h-20 bg-red-100 rounded-full mx-auto flex items-center justify-center mb-6">
              <FaExclamationTriangle className="text-red-500 text-4xl" />
            </div>
            <h2 className="text-2xl font-bold mb-2 text-gray-800">
              Are you sure?
            </h2>
            <p className="text-gray-500 mb-8">
              This action is permanent and cannot be undone.
            </p>
            <div className="flex justify-center gap-4">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="px-8 py-3 rounded-lg text-gray-600 font-semibold hover:bg-gray-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-8 py-3 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition-colors"
              >
                Delete Table
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}