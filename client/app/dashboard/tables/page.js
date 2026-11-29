'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/utils/api';
import { toast } from 'react-toastify';
import { useSocket, useRealtimeFallback } from '@/context/SocketContext';
import LoadingSpinner from '@/component/LoadingSpinner';
import {
  Armchair,
  Plus,
  Pencil,
  Trash2,
  Unlock,
  Lock,
  Sparkles,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  X,
} from 'lucide-react';

const STATUS_FILTERS = ['All', 'Clean', 'Occupied', 'Dirty', 'Blocked'];

const TABLE_STATUS_CONFIG = {
  Clean: {
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    cardHover: 'hover:border-emerald-300',
  },
  Occupied: {
    bar: 'bg-amber-500',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    cardHover: 'hover:border-amber-300',
  },
  Dirty: {
    bar: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-500',
    cardHover: 'hover:border-slate-300',
  },
  Blocked: {
    bar: 'bg-rose-500',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
    cardHover: 'hover:border-rose-300',
  },
};

export default function TablesPage() {
  const [tables, setTables] = useState([]);
  const [newTableName, setNewTableName] = useState('');
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingTableAction, setUpdatingTableAction] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // UI-only filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Edit modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingTable, setEditingTable] = useState(null);

  // Delete modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingTableId, setDeletingTableId] = useState(null);

  const socket = useSocket();

  // ===============================
  // FETCH TABLES
  // ===============================
  const silentFetchTables = useCallback(async () => {
    try {
      const { data } = await api.get('/tables');
      setTables(data);
    } catch {
      // Ignore silent background sync errors
    }
  }, []);

  useEffect(() => {
    const loadTables = async () => {
      setRefreshing(true);
      try {
        const { data } = await api.get('/tables');
        setTables(data);
      } catch (err) {
        toast.error('Failed to load tables');
      } finally {
        setInitialLoading(false);
        setRefreshing(false);
      }
    };
    loadTables();
  }, [refreshKey]);

  useEffect(() => {
    if (!socket) return;
    const handleTableStatusUpdate = ({ tableId, status }) => {
      setTables((prev) =>
        prev.map((t) => (t._id === tableId ? { ...t, status } : t))
      );
    };
    socket.on('table_status_update', handleTableStatusUpdate);
    return () => {
      socket.off('table_status_update', handleTableStatusUpdate);
    };
  }, [socket]);

  useRealtimeFallback(silentFetchTables, 5000, !initialLoading);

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

    setDeleting(true);
    try {
      await api.delete(`/tables/${deletingTableId}`);
      toast.success('Table deleted successfully!');
      setShowDeleteModal(false);
      setDeletingTableId(null);
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Failed to delete table');
    } finally {
      setDeleting(false);
    }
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
    setUpdatingTableAction(`${id}:${status}`);
    try {
      await api.put(`/tables/${id}`, { status });
      toast.success(`Table marked as ${status}`);
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Failed to update status');
    } finally {
      setUpdatingTableAction(null);
    }
  };

  const statusCounts = useMemo(() => {
    const counts = { All: tables.length, Clean: 0, Occupied: 0, Dirty: 0, Blocked: 0 };
    for (const t of tables) {
      if (counts[t.status] !== undefined) counts[t.status] += 1;
    }
    return counts;
  }, [tables]);

  const filteredTables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tables.filter((table) => {
      const matchesStatus = statusFilter === 'All' || table.status === statusFilter;
      const matchesQuery = !q || table.name?.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [tables, statusFilter, searchQuery]);

  const deletingTable = useMemo(
    () => tables.find((t) => t._id === deletingTableId) || null,
    [tables, deletingTableId]
  );

  // ===============================
  // UI
  // ===============================
  return (
    <div className="space-y-6 pb-8">
      {/* Hero Header */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 shadow-lg">
        <div className="absolute -right-16 -top-16 w-60 h-60 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-emerald-300 mb-3">
              <Armchair className="w-3.5 h-3.5" />
              Floor Layout
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Table Management
            </h1>
            <p className="text-slate-300 text-sm mt-1">
              Add floor tables, rename seating zones, and control live table availability.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs">
              <span className="text-slate-300">Total</span>{' '}
              <span className="font-bold text-white ml-1">{statusCounts.All}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-xs">
              <span className="text-emerald-200">Clean</span>{' '}
              <span className="font-bold text-emerald-300 ml-1">{statusCounts.Clean}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/30 text-xs">
              <span className="text-amber-200">Occupied</span>{' '}
              <span className="font-bold text-amber-300 ml-1">{statusCounts.Occupied}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/30 text-xs">
              <span className="text-rose-200">Blocked</span>{' '}
              <span className="font-bold text-rose-300 ml-1">{statusCounts.Blocked}</span>
            </div>
            <button
              type="button"
              onClick={() => setRefreshKey((k) => k + 1)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>
      </section>

      {/* ADD TABLE FORM CARD */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                <Plus className="w-4 h-4" />
              </span>
              Add New Table
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              New tables start as Blocked until a waiter or admin unlocks them for guests.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[`Table ${tables.length + 1}`, 'Patio 1', 'Window 1'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNewTableName(preset)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium transition"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={addTable} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Armchair className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <label htmlFor="newTableName" className="sr-only">
              New Table Name
            </label>
            <input
              id="newTableName"
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="Enter table name (e.g., Table 1, Patio Table 2, VIP Booth)"
              className="w-full pl-10 pr-4 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !newTableName.trim()}
            className="sm:w-auto w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? <LoadingSpinner className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {loading ? 'Adding Table...' : 'Add Table'}
          </button>
        </form>
      </section>

      {/* FILTER & SEARCH BAR */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((status) => {
            const isActive = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {status} ({statusCounts[status] ?? 0})
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter tables by name..."
            className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="Clear table search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>

      {/* TABLE GRID */}
      {initialLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filteredTables.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
            <Armchair className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            {tables.length === 0 ? 'No tables added yet' : 'No tables match your filter'}
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {tables.length === 0
              ? 'Use the form above to add your first table and start accepting customer orders.'
              : 'Try clearing your search or switching to the All filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredTables.map((table) => {
            const cfg = TABLE_STATUS_CONFIG[table.status] || TABLE_STATUS_CONFIG.Clean;
            return (
              <div
                key={table._id}
                className={`group relative bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col justify-between transition-all duration-200 hover:shadow-md ${cfg.cardHover}`}
              >
                <div className={`h-1.5 w-full ${cfg.bar}`} />

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-bold text-lg text-slate-900 truncate">
                        {table.name}
                      </h3>
                      <span
                        className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${cfg.badge}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                        {table.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditClick(table)}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition"
                        aria-label={`Edit ${table.name}`}
                        title="Rename table"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClick(table._id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        aria-label={`Delete ${table.name}`}
                        title="Delete table"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* STATUS CONTROLS */}
                  <div className="mt-5 pt-4 border-t border-slate-100 flex gap-2">
                    {table.status === 'Blocked' ? (
                      <button
                        type="button"
                        onClick={() => updateStatus(table._id, 'Clean')}
                        disabled={updatingTableAction?.startsWith(`${table._id}:`)}
                        className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {updatingTableAction === `${table._id}:Clean` ? (
                          <LoadingSpinner className="w-3.5 h-3.5" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                        {updatingTableAction === `${table._id}:Clean` ? 'Unblocking...' : 'Unblock Table'}
                      </button>
                    ) : table.status === 'Dirty' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => updateStatus(table._id, 'Clean')}
                          disabled={updatingTableAction?.startsWith(`${table._id}:`)}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {updatingTableAction === `${table._id}:Clean` ? (
                            <LoadingSpinner className="w-3.5 h-3.5" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          {updatingTableAction === `${table._id}:Clean` ? 'Updating...' : 'Mark Clean'}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus(table._id, 'Blocked')}
                          disabled={updatingTableAction?.startsWith(`${table._id}:`)}
                          className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1 transition disabled:opacity-50 disabled:cursor-not-allowed"
                          title="Block table"
                        >
                          {updatingTableAction === `${table._id}:Blocked` ? (
                            <LoadingSpinner className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updateStatus(table._id, 'Blocked')}
                        disabled={updatingTableAction?.startsWith(`${table._id}:`)}
                        className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {updatingTableAction === `${table._id}:Blocked` ? (
                          <LoadingSpinner className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        {updatingTableAction === `${table._id}:Blocked` ? 'Blocking...' : 'Block Table'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* EDIT MODAL */}
      {showEditModal && editingTable && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden animate-fade-in-up">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Pencil className="w-4 h-4 text-emerald-600" />
                Rename Table
              </h2>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition"
                aria-label="Close edit modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={saveTable} className="p-6 space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Table Name
                </label>
                <input
                  value={editingTable.name}
                  onChange={(e) =>
                    setEditingTable({ ...editingTable, name: e.target.value })
                  }
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="Enter table name"
                  autoFocus
                />
              </div>

              <div className="flex justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => !loading && setShowEditModal(false)}
                  disabled={loading}
                  className="px-4 py-2.5 rounded-xl text-slate-600 text-sm font-semibold hover:bg-slate-100 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !editingTable.name.trim()}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold flex items-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <LoadingSpinner className="w-4 h-4" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  {loading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 sm:p-7 rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 text-center animate-fade-in-up">
            <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-2xl mx-auto flex items-center justify-center mb-4">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Delete {deletingTable ? deletingTable.name : 'Table'}?
            </h2>
            <p className="text-sm text-slate-500 mt-2 mb-6">
              This action is permanent and will remove the table from your floor layout.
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
                {deleting ? 'Deleting...' : 'Delete Table'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
