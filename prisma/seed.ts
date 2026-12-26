import "dotenv/config";
import argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  ProductStatus,
  UserRole,
} from "../src/generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required to run seed");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function seed() {
  console.log("Seeding commerce database...");

  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "AdminPass123456!";
  const customerPassword =
    process.env.SEED_CUSTOMER_PASSWORD ?? "CustomerPass123456!";

  const [adminHash, customerHash] = await Promise.all([
    argon2.hash(adminPassword, { type: argon2.argon2id }),
    argon2.hash(customerPassword, { type: argon2.argon2id }),
  ]);

  const admin = await prisma.user.upsert({
    where: { email: "admin@commerce.local" },
    update: {},
    create: {
      email: "admin@commerce.local",
      name: "Platform Admin",
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: "alice@commerce.local" },
    update: {},
    create: {
      email: "alice@commerce.local",
      name: "Alice Johnson",
      passwordHash: customerHash,
      role: UserRole.CUSTOMER,
      isActive: true,
    },
  });

  const electronics = await prisma.category.upsert({
    where: { slug: "electronics" },
    update: {},
    create: {
      name: "Electronics",
      slug: "electronics",
      description: "Consumer electronics, audio, and everyday tech essentials.",
    },
  });

  const apparel = await prisma.category.upsert({
    where: { slug: "apparel" },
    update: {},
    create: {
      name: "Apparel",
      slug: "apparel",
      description: "Everyday clothing, hoodies, tees, and accessories.",
    },
  });

  const homeOffice = await prisma.category.upsert({
    where: { slug: "home-office" },
    update: {},
    create: {
      name: "Home Office",
      slug: "home-office",
      description: "Ergonomic workspace gear and desk accessories.",
    },
  });

  const sampleProducts = [
    {
      name: "Wireless Noise-Cancelling Headphones",
      slug: "wireless-noise-cancelling-headphones",
      sku: "ELEC-WH-100",
      description:
        "Over-ear Bluetooth headphones with adaptive noise cancellation and 35-hour battery life.",
      price: "199.99",
      stock: 50,
      images: ["https://cdn.commerce.local/products/headphones-1.jpg"],
      status: ProductStatus.ACTIVE,
      categoryId: electronics.id,
    },
    {
      name: "Mechanical Keyboard 75%",
      slug: "mechanical-keyboard-75",
      sku: "ELEC-KB-750",
      description:
        "Compact hot-swappable mechanical keyboard with tactile switches and aluminum frame.",
      price: "129.50",
      stock: 35,
      images: ["https://cdn.commerce.local/products/keyboard-1.jpg"],
      status: ProductStatus.ACTIVE,
      categoryId: electronics.id,
    },
    {
      name: "USB-C 100W GaN Charger",
      slug: "usb-c-100w-gan-charger",
      sku: "ELEC-CH-100",
      description:
        "Compact 4-port GaN wall charger supporting laptops, tablets, and phones.",
      price: "59.00",
      stock: 120,
      images: ["https://cdn.commerce.local/products/charger-1.jpg"],
      status: ProductStatus.ACTIVE,
      categoryId: electronics.id,
    },
    {
      name: "Heavyweight Cotton Hoodie",
      slug: "heavyweight-cotton-hoodie",
      sku: "APPL-HD-001",
      description:
        "420gsm organic cotton fleece hoodie with relaxed fit and double-lined hood.",
      price: "74.95",
      stock: 80,
      images: ["https://cdn.commerce.local/products/hoodie-1.jpg"],
      status: ProductStatus.ACTIVE,
      categoryId: apparel.id,
    },
    {
      name: "Merino Wool Crew Tee",
      slug: "merino-wool-crew-tee",
      sku: "APPL-TS-002",
      description:
        "Breathable odor-resistant merino wool tee suitable for travel and daily wear.",
      price: "48.00",
      stock: 60,
      images: ["https://cdn.commerce.local/products/tee-1.jpg"],
      status: ProductStatus.ACTIVE,
      categoryId: apparel.id,
    },
    {
      name: "Ergonomic Mesh Desk Chair",
      slug: "ergonomic-mesh-desk-chair",
      sku: "HOME-CH-300",
      description:
        "Adjustable lumbar support, breathable mesh backrest, and 4D armrests.",
      price: "349.00",
      stock: 15,
      images: ["https://cdn.commerce.local/products/chair-1.jpg"],
      status: ProductStatus.ACTIVE,
      categoryId: homeOffice.id,
    },
    {
      name: "Walnut Monitor Stand",
      slug: "walnut-monitor-stand",
      sku: "HOME-MS-110",
      description:
        "Solid walnut desk shelf elevating monitors for better posture and clean storage.",
      price: "89.99",
      stock: 25,
      images: ["https://cdn.commerce.local/products/stand-1.jpg"],
      status: ProductStatus.ACTIVE,
      categoryId: homeOffice.id,
    },
  ];

  for (const product of sampleProducts) {
    await prisma.product.upsert({
      where: { sku: product.sku },
      update: {},
      create: product,
    });
  }

  console.log(
    `Seed completed: admin=${admin.email}, customer=${customer.email}, categories=3, products=${sampleProducts.length}`,
  );
}

seed()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
