require('dotenv').config();

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Book = require('../models/Book');
const Category = require('../models/Category');
const Customer = require('../models/Customer');
const InventoryTransaction = require('../models/InventoryTransaction');
const User = require('../models/User');
const { recordAudit } = require('../services/auditService');

function resolveSeedPassword(envKey) {
  return process.env[envKey] || crypto.randomBytes(9).toString('base64url');
}

async function ensureUserWithRole({ name, email, password, role }, session) {
  const cleanEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: cleanEmail }).session(session);
  if (existing) {
    return { user: existing, created: false, password: null };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const [createdUser] = await User.create(
    [
      {
        name,
        email: cleanEmail,
        passwordHash,
        role,
        status: 'Active',
      },
    ],
    { session }
  );

  return { user: createdUser, created: true, password };
}

async function runSeed() {
  await connectDB();

  const session = await mongoose.startSession();
  const createdCredentials = [];

  try {
    await session.withTransaction(async () => {
      createdCredentials.length = 0;
      const adminSeed = await ensureUserWithRole(
        {
          name: 'Store Administrator',
          email: process.env.SEED_ADMIN_EMAIL || 'admin@bookstore.local',
          password: resolveSeedPassword('SEED_ADMIN_PASSWORD'),
          role: 'admin',
        },
        session
      );
      if (adminSeed.created) {
        createdCredentials.push({ role: 'admin', email: adminSeed.user.email, password: adminSeed.password });
      }

      const staffSeed = await ensureUserWithRole(
        {
          name: 'Counter Staff',
          email: process.env.SEED_STAFF_EMAIL || 'staff@bookstore.local',
          password: resolveSeedPassword('SEED_STAFF_PASSWORD'),
          role: 'staff',
        },
        session
      );
      if (staffSeed.created) {
        createdCredentials.push({ role: 'staff', email: staffSeed.user.email, password: staffSeed.password });
      }

      const customerSeed = await ensureUserWithRole(
        {
          name: 'Riya Deshmukh',
          email: process.env.SEED_CUSTOMER_EMAIL || 'customer@bookstore.local',
          password: resolveSeedPassword('SEED_CUSTOMER_PASSWORD'),
          role: 'customer',
        },
        session
      );
      if (customerSeed.created) {
        createdCredentials.push({ role: 'customer', email: customerSeed.user.email, password: customerSeed.password });
      }

      const existingCustomer = await Customer.findOne({ userId: customerSeed.user._id }).session(session);
      if (!existingCustomer) {
        await Customer.create(
          [
            {
              userId: customerSeed.user._id,
              name: customerSeed.user.name,
              email: customerSeed.user.email,
              phone: '9876543210',
              phoneNormalized: '9876543210',
              address: {
                street: '42 MG Road, Indiranagar',
                city: 'Bengaluru',
                state: 'Karnataka',
                postalCode: '560038',
              },
              customerType: 'Online',
              status: 'Active',
            },
          ],
          { session }
        );
      }

      const categorySeedList = [
        { name: 'Computer Science & IT', slug: 'computer-science-it', description: 'Programming, algorithms, databases, and systems engineering.' },
        { name: 'Fiction & Literature', slug: 'fiction-literature', description: 'Contemporary novels, classics, and short story collections.' },
        { name: 'Business & Economics', slug: 'business-economics', description: 'Management, finance, startups, and economic strategy.' },
        { name: 'Academic & Exam Prep', slug: 'academic-exam-prep', description: 'University textbooks, GATE, CAT, and reference guides.' },
        { name: 'Self-Development', slug: 'self-development', description: 'Productivity, habits, psychology, and communication skills.' },
      ];

      const categoryMap = new Map();
      for (const catData of categorySeedList) {
        let cat = await Category.findOne({ slug: catData.slug }).session(session);
        if (!cat) {
          [cat] = await Category.create([catData], { session });
        }
        categoryMap.set(catData.slug, cat._id);
      }

      const sampleBooks = [
        {
          title: 'Designing Data-Intensive Applications',
          author: 'Martin Kleppmann',
          isbn: '9781449373320',
          publisher: "O'Reilly Media",
          publicationYear: 2017,
          categorySlug: 'computer-science-it',
          description: 'Comprehensive guide to scalable, reliable, and maintainable distributed data systems.',
          price: 1650,
          discountPrice: 1490,
          stockQuantity: 18,
          lowStockThreshold: 5,
        },
        {
          title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
          author: 'Robert C. Martin',
          isbn: '9780132350884',
          publisher: 'Pearson',
          publicationYear: 2008,
          categorySlug: 'computer-science-it',
          description: 'Practical principles and patterns for writing clean, maintainable code.',
          price: 899,
          discountPrice: 749,
          stockQuantity: 24,
          lowStockThreshold: 6,
        },
        {
          title: 'Introduction to Algorithms (CLRS)',
          author: 'Thomas H. Cormen',
          isbn: '9780262046305',
          publisher: 'MIT Press',
          publicationYear: 2022,
          categorySlug: 'academic-exam-prep',
          description: 'Standard university textbook covering foundational and advanced algorithms.',
          price: 1350,
          discountPrice: null,
          stockQuantity: 4,
          lowStockThreshold: 5,
        },
        {
          title: 'Atomic Habits',
          author: 'James Clear',
          isbn: '9781847941831',
          publisher: 'Penguin Random House',
          publicationYear: 2018,
          categorySlug: 'self-development',
          description: 'Actionable framework for building good habits and breaking bad ones.',
          price: 599,
          discountPrice: 449,
          stockQuantity: 32,
          lowStockThreshold: 8,
        },
        {
          title: 'The Psychology of Money',
          author: 'Morgan Housel',
          isbn: '9789390166268',
          publisher: 'Jaico Publishing',
          publicationYear: 2020,
          categorySlug: 'business-economics',
          description: 'Timeless lessons on wealth, greed, and financial decision-making.',
          price: 499,
          discountPrice: 360,
          stockQuantity: 15,
          lowStockThreshold: 5,
        },
        {
          title: 'The White Tiger',
          author: 'Aravind Adiga',
          isbn: '9788172238476',
          publisher: 'HarperCollins India',
          publicationYear: 2008,
          categorySlug: 'fiction-literature',
          description: 'Man Booker Prize-winning novel exploring ambition and class divide in modern India.',
          price: 399,
          discountPrice: null,
          stockQuantity: 3,
          lowStockThreshold: 5,
        },
      ];

      for (const b of sampleBooks) {
        const existingBook = await Book.findOne({ isbn: b.isbn }).session(session);
        if (!existingBook) {
          const [createdBook] = await Book.create(
            [
              {
                title: b.title,
                author: b.author,
                isbn: b.isbn,
                publisher: b.publisher,
                publicationYear: b.publicationYear,
                categoryId: categoryMap.get(b.categorySlug),
                description: b.description,
                price: b.price,
                discountPrice: b.discountPrice,
                stockQuantity: b.stockQuantity,
                lowStockThreshold: b.lowStockThreshold,
                status: 'Active',
              },
            ],
            { session }
          );

          await InventoryTransaction.create(
            [
              {
                bookId: createdBook._id,
                type: 'RESTOCK',
                quantityChange: b.stockQuantity,
                previousStock: 0,
                newStock: b.stockQuantity,
                reason: 'Initial catalog stock seed',
                performedBy: adminSeed.user._id,
              },
            ],
            { session }
          );
        }
      }

      await recordAudit(
        {
          entityType: 'User',
          entityId: adminSeed.user._id,
          action: 'DATABASE_SEEDED',
          performedBy: adminSeed.user._id,
          performedByRole: 'admin',
          details: 'Executed idempotent Bookstore seed script.',
        },
        session
      );
    });

    console.log('Seed completed cleanly.');
    if (createdCredentials.length > 0) {
      console.log('Created accounts (save these credentials for local testing):');
      for (const cred of createdCredentials) {
        console.log(`  [${cred.role}] ${cred.email} / ${cred.password}`);
      }
    } else {
      console.log('Seed accounts already existed; no duplicate accounts created.');
    }
  } finally {
    await session.endSession();
    await mongoose.connection.close();
  }
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
