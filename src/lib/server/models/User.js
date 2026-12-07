import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { encrypt, decrypt, maskCardNumber } from '../security.js';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide your full name'],
      trim: true,
      maxlength: [60, 'Name cannot exceed 60 characters'],
    },
    email: {
      type: String,
      required: [true, 'Please provide a valid email'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Please provide a password'],
      minlength: [8, 'Password must be at least 8 characters long'],
      select: false,
    },
    cardName: {
      type: String,
      default: 'Primary Credit Card',
      trim: true,
    },
    cardLast4Encrypted: {
      type: String,
      default: null,
    },
    cardLimit: {
      type: Number,
      required: true,
      default: 100000,
      min: [0, 'Credit card limit cannot be negative'],
    },
    personalLimit: {
      type: Number,
      required: true,
      default: 10000,
      min: [0, 'Personal spending limit cannot be negative'],
    },
    alertThreshold: {
      type: Number,
      default: 80,
      min: [10, 'Alert threshold must be at least 10%'],
      max: [100, 'Alert threshold cannot exceed 100%'],
    },
    billingCycleDay: {
      type: Number,
      default: 1,
      min: 1,
      max: 28,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    currencySymbol: {
      type: String,
      default: '₹',
    },
    theme: {
      type: String,
      enum: ['light', 'dark'],
      default: 'dark',
    },
    syncTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    syncTokenEncrypted: {
      type: String,
      default: null,
      select: false,
    },
    syncTokenLast4: {
      type: String,
      default: null,
    },
    appsScriptUrlEncrypted: {
      type: String,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

userSchema.pre('save', async function () {
  if (this.isModified('password')) {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
  }
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

userSchema.virtual('cardLast4').get(function () {
  if (!this.cardLast4Encrypted) return '1234';
  const decrypted = decrypt(this.cardLast4Encrypted);
  return decrypted || '••••';
});

userSchema.virtual('maskedCardNumber').get(function () {
  const last4 = this.cardLast4 || '1234';
  return maskCardNumber(last4);
});

userSchema.methods.setCardLast4 = function (last4) {
  if (last4) {
    const cleanLast4 = String(last4).replace(/\D/g, '').slice(-4);
    this.cardLast4Encrypted = encrypt(cleanLast4);
  }
};

if (mongoose.models.User && !mongoose.models.User.schema.path('theme')) {
  delete mongoose.models.User;
}

const User = mongoose.models.User || mongoose.model('User', userSchema);
export default User;
