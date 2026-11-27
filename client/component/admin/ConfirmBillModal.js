'use client';

import { FaFileInvoiceDollar, FaTimes } from 'react-icons/fa';

export default function ConfirmBillModal({
  isOpen,
  tableName,
  orderCount = 0,
  totalAmount = 0,
  isProcessing = false,
  onCancel,
  onConfirm,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-gray-100 p-6 md:p-7 relative">
        <button
          type="button"
          onClick={onCancel}
          disabled={isProcessing}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition disabled:opacity-50"
          aria-label="Close confirmation dialog"
        >
          <FaTimes />
        </button>

        <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full mx-auto flex items-center justify-center mb-4 text-2xl">
          <FaFileInvoiceDollar />
        </div>

        <h2 className="text-xl font-bold text-gray-800 text-center">
          Are you sure?
        </h2>
        <p className="text-sm text-gray-500 text-center mt-2">
          Generate the final bill for{' '}
          <span className="font-bold text-gray-800">{tableName}</span>?
          This will complete {orderCount} active order{orderCount !== 1 ? 's' : ''} totaling{' '}
          <span className="font-bold text-gray-800">₹{totalAmount.toFixed(2)}</span>{' '}
          and mark the table as Dirty.
        </p>

        <div className="flex gap-3 mt-6">
          <button
            type="button"
            onClick={onCancel}
            disabled={isProcessing}
            className="flex-1 px-4 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-semibold hover:bg-gray-200 transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isProcessing}
            className="flex-1 px-4 py-2.5 rounded-xl bg-green-600 text-white font-semibold hover:bg-green-700 transition disabled:opacity-50"
          >
            {isProcessing ? 'Generating...' : 'Yes, Generate Bill'}
          </button>
        </div>
      </div>
    </div>
  );
}
