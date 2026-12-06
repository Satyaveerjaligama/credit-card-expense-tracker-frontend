import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import User from '../src/lib/server/models/User.js';
import Transaction from '../src/lib/server/models/Transaction.js';

// Load .env.local or .env without requiring dotenv
for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath)) {
    if (typeof process.loadEnvFile === 'function') {
      process.loadEnvFile(fullPath);
    } else {
      const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim();
          if (!process.env[key]) process.env[key] = val;
        }
      }
    }
    break;
  }
}

async function seed() {
  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    console.error('⚠️  Seed aborted: Cannot run database seeder in production without --force flag.');
    process.exit(1);
  }

  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB.');

    const existingDemoUser = await User.findOne({ email: 'demo@example.com' });
    if (existingDemoUser) {
      await Transaction.deleteMany({ user: existingDemoUser._id });
      await User.deleteOne({ _id: existingDemoUser._id });
    }

    console.log('Creating demo user with 1 Lakh Card Limit and 10 Thousand Personal Limit...');
    const demoUser = new User({
      name: 'Demo User',
      email: 'demo@example.com',
      password: 'Password123!',
      cardName: 'HDFC Regalia Gold Credit Card',
      cardLimit: 100000,
      personalLimit: 10000,
      alertThreshold: 80,
      billingCycleDay: 1,
      currency: 'INR',
      currencySymbol: '₹',
    });

    demoUser.setCardLast4('1234');
    await demoUser.save();
    console.log('Demo user created: demo@example.com / Password123!');

    await Transaction.deleteMany({ user: demoUser._id });

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const currentMonthTxns = [
      {
        merchant: 'Swiggy Gourmet',
        amount: 850,
        category: 'Dining',
        date: new Date(currentYear, currentMonth, 2, 20, 15),
        notes: 'Family dinner order',
      },
      {
        merchant: 'Blinkit Instant Mart',
        amount: 620,
        category: 'Groceries',
        date: new Date(currentYear, currentMonth, 3, 9, 30),
        notes: 'Weekly kitchen staples and organic milk',
      },
      {
        merchant: 'Zara Fashion Hub',
        amount: 3490,
        category: 'Shopping',
        date: new Date(currentYear, currentMonth, 4, 17, 45),
        notes: 'Casual cotton shirts',
      },
      {
        merchant: 'Shell Fuel Station',
        amount: 2000,
        category: 'Fuel',
        date: new Date(currentYear, currentMonth, 5, 8, 10),
        notes: 'Full tank premium fuel',
      },
      {
        merchant: 'Netflix Subscription',
        amount: 649,
        category: 'Subscriptions',
        date: new Date(currentYear, currentMonth, 5, 14, 0),
        notes: '4K UHD Monthly Plan',
      },
      {
        merchant: 'Starbucks Coffee',
        amount: 840,
        category: 'Dining',
        date: new Date(currentYear, currentMonth, 6, 16, 20),
        notes: 'Caramel Macchiato & Cinnamon Roll with colleague',
      },
    ];

    const historicalTxns = [
      {
        merchant: 'Amazon Superstore',
        amount: 4500,
        category: 'Shopping',
        date: new Date(currentYear, currentMonth - 1, 12),
        notes: 'Ergonomic chair accessories',
      },
      {
        merchant: 'Zomato Dining',
        amount: 1800,
        category: 'Dining',
        date: new Date(currentYear, currentMonth - 1, 15),
        notes: 'Team lunch',
      },
      {
        merchant: 'Airtel Broadband',
        amount: 1199,
        category: 'Utilities',
        date: new Date(currentYear, currentMonth - 1, 18),
        notes: 'Monthly 300 Mbps bill',
      },
      {
        merchant: 'Apollo Pharmacy',
        amount: 1600,
        category: 'Healthcare',
        date: new Date(currentYear, currentMonth - 1, 22),
        notes: 'Vitamins and routine checkup',
      },
      {
        merchant: 'Nature Basket Groceries',
        amount: 3200,
        category: 'Groceries',
        date: new Date(currentYear, currentMonth - 2, 8),
      },
      {
        merchant: 'PVR Inox Cinemas',
        amount: 1450,
        category: 'Entertainment',
        date: new Date(currentYear, currentMonth - 2, 14),
        notes: 'IMAX weekend tickets',
      },
      {
        merchant: 'Uber Rides',
        amount: 1800,
        category: 'Travel',
        date: new Date(currentYear, currentMonth - 2, 20),
      },
      {
        merchant: 'Spotify Family',
        amount: 1200,
        category: 'Subscriptions',
        date: new Date(currentYear, currentMonth - 2, 25),
      },
      {
        merchant: 'Flight Tickets - IndiGo',
        amount: 6200,
        category: 'Travel',
        date: new Date(currentYear, currentMonth - 3, 10),
        notes: 'Roundtrip flight tickets',
      },
      {
        merchant: 'Weekend Resort Stay',
        amount: 4300,
        category: 'Travel',
        date: new Date(currentYear, currentMonth - 3, 18),
      },
      {
        merchant: 'Myntra Wardrobe',
        amount: 3800,
        category: 'Shopping',
        date: new Date(currentYear, currentMonth - 4, 11),
      },
      {
        merchant: 'Swiggy Feast',
        amount: 1500,
        category: 'Dining',
        date: new Date(currentYear, currentMonth - 4, 19),
      },
      {
        merchant: 'Bescom Electricity',
        amount: 1500,
        category: 'Utilities',
        date: new Date(currentYear, currentMonth - 4, 26),
      },
      {
        merchant: 'IKEA Home Living',
        amount: 3200,
        category: 'Shopping',
        date: new Date(currentYear, currentMonth - 5, 5),
      },
      {
        merchant: 'Organic Farmer Market',
        amount: 2200,
        category: 'Groceries',
        date: new Date(currentYear, currentMonth - 5, 17),
      },
    ];

    const allTxnsToInsert = [...currentMonthTxns, ...historicalTxns].map((t) => {
      const doc = new Transaction({
        user: demoUser._id,
        amount: t.amount,
        merchant: t.merchant,
        category: t.category,
        date: t.date,
        source: 'manual',
      });
      if (t.notes) doc.setNotes(t.notes);
      return doc;
    });

    await Transaction.insertMany(allTxnsToInsert);
    console.log(`Inserted ${allTxnsToInsert.length} seed transactions successfully!`);

    const currentTotal = currentMonthTxns.reduce((sum, t) => sum + t.amount, 0);
    console.log(`Current month spending: ₹${currentTotal} / Personal Limit: ₹${demoUser.personalLimit}`);
    console.log(`Threshold alert triggered: ${(currentTotal / demoUser.personalLimit) * 100}% spent.`);

    await mongoose.disconnect();
    console.log('Seed completed successfully.');
    process.exit(0);
  } catch (err) {
    console.error('Seed error:', err);
    process.exit(1);
  }
}

seed();
