const mongoose = require('mongoose');
const { normalizeEmail, normalizePhone } = require('../utils/normalizeContact');

const addressSchema = new mongoose.Schema(
  {
    street: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    postalCode: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const customerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: undefined,
    },
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      minlength: [2, 'Customer name must be at least 2 characters'],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: undefined,
    },
    phone: {
      type: String,
      trim: true,
      default: undefined,
    },
    phoneNormalized: {
      type: String,
      trim: true,
      default: undefined,
    },
    address: {
      type: addressSchema,
      default: () => ({}),
    },
    customerType: {
      type: String,
      enum: ['Online', 'Walk-in'],
      default: 'Online',
      index: true,
    },
    status: {
      type: String,
      enum: ['Active', 'Blocked'],
      default: 'Active',
    },
  },
  { timestamps: true }
);

customerSchema.pre('validate', function normalizeFields() {
  this.email = normalizeEmail(this.email);
  this.phoneNormalized = normalizePhone(this.phone);
});

customerSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: 'objectId' } } }
);
customerSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } }
);
customerSchema.index(
  { phoneNormalized: 1 },
  { unique: true, partialFilterExpression: { phoneNormalized: { $type: 'string' } } }
);

module.exports = mongoose.model('Customer', customerSchema);

