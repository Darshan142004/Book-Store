import { useEffect, useState } from 'react';
import { CartContext } from './contexts';

const CART_STORAGE_KEY = 'bookstore_cart_v1';

function loadInitialCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(loadInitialCart);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const addItem = (book, quantity = 1) => {
    const qtyToAdd = Math.max(1, Number(quantity) || 1);
    const effectivePrice =
      book.discountPrice !== null && book.discountPrice !== undefined
        ? book.discountPrice
        : book.price;

    setItems((prev) => {
      const existing = prev.find((i) => i.bookId === book._id);
      if (existing) {
        const nextQty = Math.min(book.stockQuantity, existing.quantity + qtyToAdd);
        return prev.map((i) =>
          i.bookId === book._id
            ? {
                ...i,
                title: book.title,
                author: book.author,
                isbn: book.isbn,
                price: book.price,
                discountPrice: book.discountPrice,
                effectivePrice,
                coverImage: book.coverImage || '',
                stockQuantity: book.stockQuantity,
                quantity: nextQty,
              }
            : i
        );
      }

      if (book.stockQuantity < 1) return prev;

      return [
        ...prev,
        {
          bookId: book._id,
          title: book.title,
          author: book.author,
          isbn: book.isbn,
          price: book.price,
          discountPrice: book.discountPrice,
          effectivePrice,
          coverImage: book.coverImage || '',
          stockQuantity: book.stockQuantity,
          quantity: Math.min(book.stockQuantity, qtyToAdd),
        },
      ];
    });
  };

  const updateQuantity = (bookId, nextQuantity) => {
    const qty = Number(nextQuantity);
    if (!Number.isFinite(qty) || qty < 1) {
      setItems((prev) => prev.filter((i) => i.bookId !== bookId));
      return;
    }

    setItems((prev) =>
      prev.map((i) =>
        i.bookId === bookId
          ? { ...i, quantity: Math.min(i.stockQuantity, Math.floor(qty)) }
          : i
      )
    );
  };

  const removeItem = (bookId) => {
    setItems((prev) => prev.filter((i) => i.bookId !== bookId));
  };

  const clearCart = () => {
    setItems([]);
  };

  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        totalCount,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

