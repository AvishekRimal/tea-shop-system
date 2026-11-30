'use client';

import { Receipt, X } from 'lucide-react';
import LoadingSpinner from '@/component/LoadingSpinner';

export default function ConfirmBillModal({
  isOpen,
  tableName,
  orderCount = 0,
  totalAmount = 0,
  unservedCount = 0,
  paymentMethod = 'Cash',
  isProcessing = false,
  onCancel,
  onConfirm,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[60] p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 p-6 md:p-7 relative animate-fade-in-up">
        <button
          type="button"
          onClick={onCancel}
          disabled={isProcessing}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition disabled:opacity-50"
          aria-label="Close confirmation dialog"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-2xl mx-auto flex items-center justify-center mb-4">
          <Receipt className="w-7 h-7" />
        </div>

        <h2 className="text-xl font-bold text-slate-900 text-center">
          Generate Final Bill?
        </h2>
        <p className="text-sm text-slate-500 text-center mt-2">
          Confirm <span className="font-semibold text-slate-800">{paymentMethod}</span> checkout for{' '}
          <span className="font-bold text-slate-900">{tableName}</span>?
          This will complete {orderCount} active order{orderCount !== 1 ? 's' : ''} totaling{' '}
          <span className="font-bold text-emerald-700">₹{totalAmount.toFixed(2)}</span>{' '}
          and mark the table as Dirty.
        </p>

        {unservedCount > 0 && (
          <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 text-center font-medium">
            {unservedCount} order{unservedCount > 1 ? 's are' : ' is'} still Pending/Cooking/Ready and will be included in this final bill.
          </div>
        )}

        <div className="flex gap-3 mt-6">
          <button
            type="button"
            onClick={onCancel}
            disabled={isProcessing}
            className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200 transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isProcessing}
            className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isProcessing && <LoadingSpinner className="w-4 h-4 text-white" />}
            {isProcessing ? 'Generating...' : 'Yes, Generate Bill'}
          </button>
        </div>
      </div>
    </div>
  );
}
