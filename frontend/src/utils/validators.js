const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email) {
  if (!email || !email.trim()) return 'Email address is required.';
  if (!EMAIL_REGEX.test(email.trim())) return 'Please enter a valid email address.';
  return '';
}

export function validateLoginForm({ email, password }) {
  const errors = {};
  const emailErr = validateEmail(email);
  if (emailErr) errors.email = emailErr;
  if (!password) errors.password = 'Password is required.';
  return errors;
}

export function validateRegisterForm({ name, email, phone, password, confirmPassword }) {
  const errors = {};
  if (!name || name.trim().length < 2) {
    errors.name = 'Full name must be at least 2 characters.';
  }
  const emailErr = validateEmail(email);
  if (emailErr) errors.email = emailErr;

  if (phone && phone.replace(/\D/g, '').length < 10) {
    errors.phone = 'Enter a valid 10-digit phone number or leave blank.';
  }

  if (!password || password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }
  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  return errors;
}

export function validateBookForm({ title, author, isbn, categoryId, price, discountPrice, stockQuantity, coverImage }) {
  const errors = {};
  if (!title || title.trim().length < 2) errors.title = 'Book title is required.';
  if (!author || author.trim().length < 2) errors.author = 'Author name is required.';

  const cleanIsbn = (isbn || '').replace(/[\s-]/g, '').toUpperCase();
  if (!cleanIsbn) {
    errors.isbn = 'ISBN is required.';
  } else if (!/^(?:\d{10}|\d{9}X|\d{13})$/.test(cleanIsbn)) {
    errors.isbn = 'Enter a valid 10-digit or 13-digit ISBN.';
  }

  if (!categoryId) errors.categoryId = 'Please select a category.';

  const numPrice = Number(price);
  if (price === '' || !Number.isFinite(numPrice) || numPrice < 0) {
    errors.price = 'Enter a valid INR price (0 or greater).';
  }

  if (discountPrice !== '' && discountPrice !== null && discountPrice !== undefined) {
    const numDiscount = Number(discountPrice);
    if (!Number.isFinite(numDiscount) || numDiscount < 0 || numDiscount >= numPrice) {
      errors.discountPrice = 'Discount price must be non-negative and less than price.';
    }
  }

  if (stockQuantity !== undefined && stockQuantity !== '') {
    const qty = Number(stockQuantity);
    if (!Number.isInteger(qty) || qty < 0) {
      errors.stockQuantity = 'Stock quantity must be a whole number (0 or greater).';
    }
  }

  if (coverImage && coverImage.trim()) {
    try {
      const parsed = new URL(coverImage.trim());
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        errors.coverImage = 'Cover image URL must start with http:// or https://.';
      }
    } catch {
      errors.coverImage = 'Enter a valid cover image URL or leave blank.';
    }
  }
  return errors;
}

export function validateShippingAddress(addr) {
  const errors = {};
  if (!addr.street?.trim()) errors.street = 'Street address is required.';
  if (!addr.city?.trim()) errors.city = 'City is required.';
  if (!addr.state?.trim()) errors.state = 'State is required.';
  if (!addr.postalCode?.trim() || addr.postalCode.trim().length < 5) {
    errors.postalCode = 'Valid postal code is required.';
  }
  if (!addr.phone?.trim() || addr.phone.replace(/\D/g, '').length < 10) {
    errors.phone = 'Valid 10-digit phone number is required.';
  }
  return errors;
}

