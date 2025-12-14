// 'use client';
// import { useState, useEffect } from 'react';
// import { useParams, useRouter } from 'next/navigation';
// import api from '@/utils/api';
// import { FaArrowLeft, FaShoppingCart, FaClock, FaCheckCircle } from 'react-icons/fa';
// import { toast } from 'react-toastify';

// export default function CustomerMenu() {
//   const { id: tableId } = useParams(); // Get table ID from URL
//   const router = useRouter();

//   const [menu, setMenu] = useState([]);
//   const [table, setTable] = useState(null);
//   const [cart, setCart] = useState({}); // Format: { itemId: quantity }
//   const [loading, setLoading] = useState(false);
//   const [orderPlaced, setOrderPlaced] = useState(false);

//   // 1. Fetch Menu & Table Details
//   useEffect(() => {
//     const fetchData = async () => {
//       try {
//         const [menuRes, tableRes] = await Promise.all([
//           api.get('/menu'),
//           api.get(`/tables/${tableId}`)
//         ]);
//         setMenu(menuRes.data);
//         setTable(tableRes.data);
//       } catch (err) {
//         console.error("Error loading data");
//         // If table doesn't exist, go back home
//         router.push('/');
//       }
//     };
//     if (tableId) fetchData();
//   }, [tableId, router]);

//   // 2. Cart Logic
//   const addToCart = (itemId) => {
//     setCart(prev => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
//   };

//   const removeFromCart = (itemId) => {
//     setCart(prev => {
//       const newQty = (prev[itemId] || 0) - 1;
//       if (newQty <= 0) {
//         const copy = { ...prev };
//         delete copy[itemId];
//         return copy;
//       }
//       return { ...prev, [itemId]: newQty };
//     });
//   };

//   const getCartTotal = () => {
//     return Object.entries(cart).reduce((total, [itemId, qty]) => {
//       const item = menu.find(i => i._id === itemId);
//       return total + (item ? item.price * qty : 0);
//     }, 0);
//   };

//   const getCartCount = () => Object.values(cart).reduce((a, b) => a + b, 0);

//   // 3. Place Order
//   const handlePlaceOrder = async () => {
//     if (getCartCount() === 0) return;
//     setLoading(true);

//     const orderItems = Object.entries(cart).map(([itemId, quantity]) => {
//       const item = menu.find(i => i._id === itemId);
//       return {
//         menuItem: itemId,
//         name: item.name,
//         price: item.price,
//         quantity
//       };
//     });

//     try {
//       await api.post('/orders', {
//         tableId,
//         items: orderItems,
//         totalAmount: getCartTotal()
//       });
//       setOrderPlaced(true);
//       setCart({}); // Clear cart
//     } catch (err) {
//       toast.error("Failed to place order. Please try again.");
//     }
//     setLoading(false);
//   };

//   // If Success
//   if (orderPlaced) {
//     return (
//       <div className="h-screen flex flex-col items-center justify-center bg-green-50 p-6 text-center">
//         <FaCheckCircle className="text-green-600 text-6xl mb-4" />
//         <h1 className="text-3xl font-bold text-gray-800">Order Placed!</h1>
//         <p className="text-gray-600 mt-2">The kitchen has received your order for {table?.name}.</p>
//         <button 
//           onClick={() => setOrderPlaced(false)}
//           className="mt-8 bg-green-600 text-white px-6 py-3 rounded-full font-bold shadow-lg"
//         >
//           Order More Items
//         </button>
//       </div>
//     );
//   }

//   return (
//     <div className="pb-24 bg-gray-50 min-h-screen">
//       {/* Header */}
//       <div className="bg-white p-4 sticky top-0 z-10 shadow-sm flex items-center justify-between">
//         <button onClick={() => router.push('/')} className="text-gray-600">
//           <FaArrowLeft />
//         </button>
//         <h1 className="font-bold text-lg">{table ? table.name : 'Loading...'}</h1>
//         <div className="w-6"></div> {/* Spacer */}
//       </div>

//       {/* Menu List */}
//       <div className="p-4 space-y-4">
//         {menu.map(item => (
//           <div key={item._id} className="bg-white p-3 rounded-xl shadow-sm border flex gap-4">
//             {/* Image */}
//             <div className="w-24 h-24 bg-gray-200 rounded-lg overflow-hidden flex-shrink-0">
//               <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
//             </div>
            
//             {/* Info */}
//             <div className="flex-1 flex flex-col justify-between">
//               <div>
//                 <h3 className="font-bold text-gray-800">{item.name}</h3>
//                 <p className="text-xs text-gray-500 line-clamp-2">{item.description}</p>
//               </div>
              
//               <div className="flex justify-between items-end mt-2">
//                 <div>
//                   <span className="text-sm font-bold text-black">₹{item.price}</span>
//                   <div className="text-[10px] text-gray-400 flex items-center gap-1">
//                     <FaClock /> {item.estimatedCookingTime}m
//                   </div>
//                 </div>

//                 {/* Add/Remove Buttons */}
//                 <div className="bg-gray-100 rounded-lg flex items-center">
//                   {cart[item._id] ? (
//                     <>
//                       <button onClick={() => removeFromCart(item._id)} className="px-3 py-1 text-green-700 font-bold">-</button>
//                       <span className="text-sm font-bold w-4 text-center">{cart[item._id]}</span>
//                       <button onClick={() => addToCart(item._id)} className="px-3 py-1 text-green-700 font-bold">+</button>
//                     </>
//                   ) : (
//                     <button 
//                       onClick={() => addToCart(item._id)}
//                       className="px-4 py-1.5 bg-green-100 text-green-700 text-xs font-bold rounded-lg uppercase"
//                     >
//                       ADD
//                     </button>
//                   )}
//                 </div>
//               </div>
//             </div>
//           </div>
//         ))}
//       </div>

//       {/* Floating Cart Footer */}
//       {getCartCount() > 0 && (
//         <div className="fixed bottom-0 left-0 w-full bg-white border-t p-4 shadow-2xl z-20">
//           <div className="flex justify-between items-center mb-3">
//              <span className="text-gray-500 text-sm">{getCartCount()} items in cart</span>
//              <span className="font-bold text-xl">₹{getCartTotal()}</span>
//           </div>
//           <button 
//             onClick={handlePlaceOrder}
//             disabled={loading}
//             className="w-full bg-black text-white py-3 rounded-xl font-bold text-lg flex justify-center items-center gap-2 hover:bg-gray-800 transition"
//           >
//             {loading ? 'Sending...' : <>Place Order <FaShoppingCart /></>}
//           </button>
//         </div>
//       )}
//     </div>
//   );
// }


'use client';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import api from '@/utils/api';
import { FiArrowLeft, FiPlus, FiMinus, FiShoppingBag, FiCheckCircle } from 'react-icons/fi';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

export default function CustomerMenu() {
  const { id: tableId } = useParams();
  const router = useRouter();

  const [menu, setMenu] = useState([]);
  const [table, setTable] = useState(null);
  const [cart, setCart] = useState({}); // Format: { itemId: quantity }
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);

  // --- 1. Data Fetching ---
  useEffect(() => {
    const fetchData = async () => {
      if (!tableId) return;
      try {
        const [menuRes, tableRes] = await Promise.all([
          api.get('/menu'),
          api.get(`/tables/${tableId}`)
        ]);
        setMenu(menuRes.data);
        setTable(tableRes.data);
      } catch (err) {
        console.error("Error loading data:", err);
        toast.error("Could not find that table. Redirecting home.");
        router.push('/');
      }
    };
    fetchData();
  }, [tableId, router]);

  // --- 2. Cart Logic ---
  const addToCart = (itemId) => {
    setCart(prev => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
  };

  const removeFromCart = (itemId) => {
    setCart(prev => {
      const newQuantity = (prev[itemId] || 0) - 1;
      if (newQuantity <= 0) {
        const newCart = { ...prev };
        delete newCart[itemId];
        return newCart;
      }
      return { ...prev, [itemId]: newQuantity };
    });
  };

  const getCartCount = () => Object.values(cart).reduce((total, quantity) => total + quantity, 0);

  const getCartTotal = () => {
    return Object.entries(cart).reduce((total, [itemId, quantity]) => {
      const item = menu.find(i => i._id === itemId);
      return total + (item ? item.price * quantity : 0);
    }, 0);
  };

  // --- 3. Order Placement ---
  const handlePlaceOrder = async () => {
    if (getCartCount() === 0) return;
    setIsSubmitting(true);

    const orderItems = Object.entries(cart).map(([itemId, quantity]) => {
      const item = menu.find(i => i._id === itemId);
      return { menuItem: itemId, name: item.name, price: item.price, quantity };
    });

    try {
      await api.post('/orders', {
        tableId,
        items: orderItems,
        totalAmount: getCartTotal()
      });
      setOrderPlaced(true);
      setCart({}); // Reset cart on success
    } catch (err) {
      toast.error("Failed to place order. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- RENDER LOGIC ---

  if (orderPlaced) {
    return (
      <div className="h-screen bg-white flex flex-col items-center justify-center p-6 text-center">
        <FiCheckCircle className="text-blue-600 text-7xl mb-5" />
        <h1 className="text-3xl font-bold text-slate-800">Order Placed Successfully!</h1>
        <p className="text-slate-500 mt-2 max-w-sm">
          The kitchen has received your order for {table?.name}. Your items are being prepared.
        </p>
        <button
          onClick={() => setOrderPlaced(false)}
          className="mt-8 bg-slate-800 text-white px-8 py-3 rounded-lg font-semibold shadow-sm hover:bg-slate-700 transition-colors"
        >
          Place Another Order
        </button>
      </div>
    );
  }

  return (
    <>
      <ToastContainer position="bottom-center" theme="colored" />
      <div className="bg-slate-50 min-h-screen pb-40">
        {/* Header */}
        <header className="bg-white/80 backdrop-blur-lg p-4 sticky top-0 z-10 border-b border-slate-200 flex items-center">
          <button onClick={() => router.push('/')} className="text-slate-600 p-2 rounded-full hover:bg-slate-100">
            <FiArrowLeft size={20} />
          </button>
          <h1 className="font-bold text-xl text-slate-800 text-center flex-1">
            {table ? `Table ${table.name}` : 'Loading...'}
          </h1>
          <div className="w-10"></div> {/* Spacer to balance the back button */}
        </header>

        {/* Menu Grid */}
        <main className="p-4 md:p-6">
          <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {menu.map(item => (
              <div key={item._id} className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden transition-shadow hover:shadow-lg">
                <img
                  src={item.image || 'https://via.placeholder.com/400x300'}
                  alt={item.name}
                  className="w-full h-40 object-cover"
                />
                <div className="p-4 flex flex-col flex-grow">
                  <h3 className="font-bold text-lg text-slate-800">{item.name}</h3>
                  <p className="text-sm text-slate-500 line-clamp-2 mt-1 flex-grow">{item.description}</p>
                  
                  <div className="flex justify-between items-center mt-4">
                    <span className="text-md font-bold text-slate-900">₹{item.price.toFixed(2)}</span>
                    
                    {/* Add/Remove Buttons */}
                    <div className="flex items-center">
                      {!cart[item._id] ? (
                        <button
                          onClick={() => addToCart(item._id)}
                          className="px-4 py-2 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg uppercase hover:bg-blue-100 transition-colors"
                        >
                          Add
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 bg-slate-100 rounded-lg p-1">
                          <button onClick={() => removeFromCart(item._id)} className="p-1.5 text-slate-600 hover:text-blue-600">
                            <FiMinus />
                          </button>
                          <span className="font-bold text-slate-800 w-5 text-center">{cart[item._id]}</span>
                          <button onClick={() => addToCart(item._id)} className="p-1.5 text-slate-600 hover:text-blue-600">
                            <FiPlus />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </main>

        {/* Floating Cart Footer */}
        {getCartCount() > 0 && (
          <footer className="fixed bottom-0 left-0 w-full bg-white border-t border-slate-200 p-4 shadow-top z-20">
            <div className="max-w-4xl mx-auto flex justify-between items-center">
              <div>
                <span className="text-sm text-slate-500">{getCartCount()} item{getCartCount() > 1 && 's'}</span>
                <p className="font-bold text-xl text-slate-900">₹{getCartTotal().toFixed(2)}</p>
              </div>
              <button
                onClick={handlePlaceOrder}
                disabled={isSubmitting}
                className="bg-slate-900 text-white py-3 px-6 rounded-lg font-bold text-lg flex items-center gap-2 hover:bg-slate-700 transition-colors disabled:bg-slate-400"
              >
                {isSubmitting ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Placing...
                  </>
                ) : (
                  <>
                    <FiShoppingBag /> Place Order
                  </>
                )}
              </button>
            </div>
          </footer>
        )}
      </div>
    </>
  );
}