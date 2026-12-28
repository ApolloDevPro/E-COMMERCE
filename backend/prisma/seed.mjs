// ShopKart development seed — idempotent.
// Run with: npm run db:seed  (Node 26 executes this .mjs directly)
import { PrismaClient } from "@prisma/client";
import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password.normalize("NFKC"), salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$16384$8$1$${salt.toString("hex")}$${derived.toString("hex")}`;
}

const prisma = new PrismaClient();

const ALL_PERMISSIONS = [
  ["catalogue:manage", "Create and maintain products, categories and brands"],
  ["users:manage", "View and manage customer accounts"],
  ["roles:manage", "Assign roles and permissions to users"],
  ["orders:manage", "Process and update orders"],
  ["orders:view", "View orders across customers"],
  ["inventory:manage", "Maintain stock counts and receipts"],
  ["support:manage", "Handle support tickets and disputes"],
  ["payments:manage", "Initiate, verify and reconcile payments"],
  ["refunds:manage", "Approve and process refunds"],
  ["reports:view", "View sales and operational reports"],
  ["settings:manage", "Change store-wide settings"],
  ["content:manage", "Manage homepage and editorial content"],
  ["deliveries:manage", "Assign riders and update delivery status"],
  ["sellers:manage", "Approve sellers, seller products and commission rules"],
  ["payouts:manage", "Review and process seller payouts"],
];

const ROLE_DEFINITIONS = [
  { code: "SUPER_ADMIN", name: "Super Administrator", description: "Full access to every ShopKart function.", permissions: ALL_PERMISSIONS.map((p) => p[0]) },
  { code: "ADMINISTRATOR", name: "Administrator", description: "Runs the store day to day.", permissions: ALL_PERMISSIONS.map((p) => p[0]).filter((p) => p !== "roles:manage") },
  { code: "CUSTOMER", name: "Customer", description: "Shops on ShopKart.", permissions: [] },
  { code: "SELLER", name: "Seller", description: "Manages own products and orders (Release 2 marketplace).", permissions: [] },
  { code: "DELIVERY_PERSONNEL", name: "Delivery Personnel", description: "Delivers assigned orders and records proof and cash.", permissions: ["deliveries:manage"] },
  { code: "CUSTOMER_SUPPORT_AGENT", name: "Customer Support Agent", description: "Handles support tickets and disputes.", permissions: ["support:manage", "orders:view"] },
  { code: "FINANCE_OFFICER", name: "Finance Officer", description: "Reconciles payments and approves refunds and payouts.", permissions: ["payments:manage", "refunds:manage", "reports:view", "orders:view", "payouts:manage"] },
  { code: "INVENTORY_MANAGER", name: "Inventory Manager", description: "Maintains stock and receipts.", permissions: ["inventory:manage", "catalogue:manage"] },
];

async function syncRbac() {
  const permIds = new Map();
  for (const [code, description] of ALL_PERMISSIONS) {
    const p = await prisma.permission.upsert({
      where: { code },
      update: { description },
      create: { code, description },
    });
    permIds.set(code, p.id);
  }
  for (const role of ROLE_DEFINITIONS) {
    const r = await prisma.role.upsert({
      where: { code: role.code },
      update: { name: role.name, description: role.description },
      create: { code: role.code, name: role.name, description: role.description },
    });
    const allPerms = await prisma.permission.findMany({ select: { id: true, code: true } });
    const keepIds = allPerms.filter((p) => role.permissions.includes(p.code)).map((p) => p.id);
    await prisma.rolePermission.deleteMany({ where: { roleId: r.id, permissionId: { notIn: keepIds } } });
    for (const code of role.permissions) {
      const permissionId = permIds.get(code);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: r.id, permissionId } },
        update: {},
        create: { roleId: r.id, permissionId },
      });
    }
  }
}

async function upsertUser({ fullName, email, phone, password, roles, verified = true }) {
  const passwordHash = await hashPassword(password);
  const user = await prisma.user.upsert({
    where: { email },
    update: {
      fullName,
      phone: phone ?? null,
      passwordHash,
      status: "ACTIVE",
      ...(verified ? { emailVerifiedAt: new Date(), phoneVerifiedAt: phone ? new Date() : null } : {}),
      termsAcceptedAt: new Date(),
      termsVersion: "2026-12-v1",
    },
    create: {
      fullName,
      email,
      phone: phone ?? null,
      passwordHash,
      status: "ACTIVE",
      ...(verified ? { emailVerifiedAt: new Date(), phoneVerifiedAt: phone ? new Date() : null } : {}),
      termsAcceptedAt: new Date(),
      termsVersion: "2026-12-v1",
    },
  });
  await prisma.userRole.deleteMany({ where: { userId: user.id } });
  for (const code of roles) {
    const role = await prisma.role.findUnique({ where: { code } });
    if (role) {
      await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
    }
  }
  return user;
}

const CATEGORIES = [
  { name: "Electronics", slug: "electronics", sortOrder: 1 },
  { name: "Smartphones", slug: "smartphones", parent: "electronics", sortOrder: 1 },
  { name: "Laptops & Computers", slug: "laptops-computers", parent: "electronics", sortOrder: 2 },
  { name: "Audio & Wearables", slug: "audio-wearables", parent: "electronics", sortOrder: 3 },
  { name: "Fashion", slug: "fashion", sortOrder: 2 },
  { name: "Men's Fashion", slug: "mens-fashion", parent: "fashion", sortOrder: 1 },
  { name: "Women's Fashion", slug: "womens-fashion", parent: "fashion", sortOrder: 2 },
  { name: "Shoes", slug: "shoes", parent: "fashion", sortOrder: 3 },
  { name: "Home & Kitchen", slug: "home-kitchen", sortOrder: 3 },
  { name: "Beauty & Personal Care", slug: "beauty-personal-care", sortOrder: 4 },
  { name: "Groceries", slug: "groceries", sortOrder: 5 },
];

const BRANDS = ["Samsung", "Apple", "Tecno", "HP", "Sony", "Nike", "Adidas", "LG", "Nivea", "FreshHome"];

const PRODUCTS = [
  {
    name: "Samsung Galaxy A55 5G",
    slug: "samsung-galaxy-a55-5g",
    sku: "SK-SAM-A55",
    description:
      "A dependable 5G smartphone with a vivid 6.6-inch Super AMOLED display, 50MP OIS camera and all-day 5000mAh battery. Dual SIM, expandable storage and fast charging out of the box.",
    category: "smartphones",
    brand: "Samsung",
    price: 1850000,
    discountPrice: 1699000,
    featured: true,
    weightGrams: 213,
    dimensions: { lengthCm: 16.1, widthCm: 7.8, heightCm: 0.8 },
    specifications: { Display: "6.6\" Super AMOLED 120Hz", Camera: "50MP + 12MP + 5MP", Battery: "5000mAh", OS: "Android 14" },
    sales: 140,
    views: 2100,
    variants: [
      { sku: "SK-SAM-A55-128-BLK", title: "128GB / Awesome Navy", color: "Black", storageCapacity: "128GB", stock: 24 },
      { sku: "SK-SAM-A55-256-BLU", title: "256GB / Awesome Iceblue", color: "Blue", storageCapacity: "256GB", stock: 4, priceOverride: 1999000 },
    ],
    reviews: [{ rating: 5, title: "Great value", body: "Battery lasts two days and the camera is excellent for the price." }, { rating: 4, title: "Solid phone", body: "Smooth performance, though it takes a while to charge fully." }],
  },
  {
    name: "Apple iPhone 15 128GB",
    slug: "apple-iphone-15-128gb",
    sku: "SK-APP-IP15",
    description:
      "iPhone 15 with Dynamic Island, a 48MP Main camera with 2x Telephoto, USB-C and the powerful A16 Bionic chip. Ceramic Shield front and colour-infused back glass.",
    category: "smartphones",
    brand: "Apple",
    price: 4200000,
    discountPrice: 3999000,
    featured: true,
    weightGrams: 171,
    dimensions: { lengthCm: 14.8, widthCm: 7.2, heightCm: 0.8 },
    specifications: { Display: "6.1\" Super Retina XDR", Chip: "A16 Bionic", Camera: "48MP Main + 12MP Ultra Wide", Charging: "USB-C" },
    sales: 95,
    views: 3400,
    variants: [
      { sku: "SK-APP-IP15-128-BLK", title: "128GB / Black", color: "Black", storageCapacity: "128GB", stock: 12 },
      { sku: "SK-APP-IP15-128-PNK", title: "128GB / Pink", color: "Pink", storageCapacity: "128GB", stock: 3 },
    ],
    reviews: [{ rating: 5, title: "Love it", body: "Switched from Android and the camera is a big upgrade. Arrived sealed." }],
  },
  {
    name: "Tecno Spark 20C",
    slug: "tecno-spark-20c",
    sku: "SK-TEC-SP20C",
    description:
      "Budget-friendly smartphone with a large 6.6-inch HD+ display, 50MP main camera, 5000mAh battery and side-mounted fingerprint sensor. Ideal everyday phone.",
    category: "smartphones",
    brand: "Tecno",
    price: 520000,
    discountPrice: 475000,
    featured: false,
    weightGrams: 190,
    specifications: { Display: "6.6\" HD+", Camera: "50MP", Battery: "5000mAh", Network: "4G LTE" },
    sales: 310,
    views: 4200,
    variants: [
      { sku: "SK-TEC-SP20C-64-BLK", title: "64GB / Gravity Black", color: "Black", storageCapacity: "64GB", stock: 46 },
      { sku: "SK-TEC-SP20C-128-GRN", title: "128GB / Magic Skin Green", color: "Green", storageCapacity: "128GB", stock: 18, priceOverride: 590000 },
    ],
    reviews: [{ rating: 4, title: "Good budget option", body: "Does everything I need for the price. Speakers are loud." }],
  },
  {
    name: "HP Pavilion 14 Core i5 Laptop",
    slug: "hp-pavilion-14-core-i5",
    sku: "SK-HP-PAV14",
    description:
      "Thin and light 14-inch laptop with an Intel Core i5 processor, 16GB RAM and 512GB NVMe SSD. Perfect for students and professionals on the go.",
    category: "laptops-computers",
    brand: "HP",
    price: 3450000,
    discountPrice: null,
    featured: true,
    weightGrams: 1400,
    dimensions: { lengthCm: 32.5, widthCm: 21.6, heightCm: 1.7 },
    specifications: { Processor: "Intel Core i5-1335U", RAM: "16GB DDR4", Storage: "512GB SSD", Display: "14\" FHD IPS" },
    sales: 52,
    views: 1500,
    variants: [
      { sku: "SK-HP-PAV14-16-512-SLV", title: "16GB / 512GB SSD / Silver", color: "Silver", storageCapacity: "512GB", stock: 7 },
    ],
    reviews: [{ rating: 4, title: "Fast and portable", body: "Great battery life and keyboard. Fan can get loud under load." }],
  },
  {
    name: "Sony WH-CH720N Wireless Headphones",
    slug: "sony-wh-ch720n-wireless-headphones",
    sku: "SK-SON-WHCH720",
    description:
      "Lightweight wireless noise-cancelling headphones with up to 35 hours of battery life, multipoint connection and clear hands-free calling.",
    category: "audio-wearables",
    brand: "Sony",
    price: 420000,
    discountPrice: 349000,
    featured: false,
    weightGrams: 192,
    specifications: { Type: "Over-ear", "Battery life": "35 hours", "Noise cancelling": "Yes", Connectivity: "Bluetooth 5.2" },
    sales: 120,
    views: 1900,
    variants: [
      { sku: "SK-SON-WHCH720-BLK", title: "Black", color: "Black", stock: 20 },
      { sku: "SK-SON-WHCH720-WHT", title: "White", color: "White", stock: 6 },
    ],
    reviews: [{ rating: 5, title: "Excellent ANC", body: "Blocks office noise well and is very comfortable for long calls." }],
  },
  {
    name: "Samsung Galaxy Watch 6",
    slug: "samsung-galaxy-watch-6",
    sku: "SK-SAM-GW6",
    description:
      "Health-focused smartwatch with sleep coaching, heart-rate monitoring, body composition analysis and a sleek round display that pairs with Android phones.",
    category: "audio-wearables",
    brand: "Samsung",
    price: 890000,
    discountPrice: null,
    featured: false,
    weightGrams: 33,
    specifications: { Display: "1.3\" Super AMOLED", Battery: "300mAh", Sensors: "HR, SpO2, Sleep", Water: "5ATM" },
    sales: 40,
    views: 800,
    variants: [{ sku: "SK-SAM-GW6-40-BLK", title: "40mm / Black", color: "Black", size: "40mm", stock: 9 }],
    reviews: [],
  },
  {
    name: "Nike Air Zoom Pegasus 40",
    slug: "nike-air-zoom-pegasus-40",
    sku: "SK-NIKE-PEG40",
    description:
      "Responsive everyday running shoe with dual Zoom Air units and a breathable engineered mesh upper. A trusted favourite for daily training and walking.",
    category: "shoes",
    brand: "Nike",
    price: 620000,
    discountPrice: 540000,
    featured: true,
    weightGrams: 280,
    specifications: { Upper: "Engineered mesh", Cushioning: "React foam + Zoom Air", Use: "Road running", Closure: "Lace-up" },
    sales: 230,
    views: 2600,
    variants: [
      { sku: "SK-NIKE-PEG40-42-BLK", title: "Black / UK 8 (EU 42)", color: "Black", size: "42", stock: 14 },
      { sku: "SK-NIKE-PEG40-43-WHT", title: "White / UK 9 (EU 43)", color: "White", size: "43", stock: 5 },
      { sku: "SK-NIKE-PEG40-44-BLU", title: "Blue / UK 10 (EU 44)", color: "Blue", size: "44", stock: 0 },
    ],
    reviews: [{ rating: 5, title: "Very comfortable", body: "Feels light and springy. True to size for me." }, { rating: 4, title: "Good trainers", body: "Great cushioning, wish it had wider colour options." }],
  },
  {
    name: "Adidas Essentials Hoodie",
    slug: "adidas-essentials-hoodie",
    sku: "SK-ADI-HOODIE",
    description:
      "Soft cotton-blend pullover hoodie with a drawstring hood, kangaroo pocket and classic Adidas logo. A cosy staple for cool evenings.",
    category: "mens-fashion",
    brand: "Adidas",
    price: 260000,
    discountPrice: 219000,
    featured: false,
    weightGrams: 560,
    specifications: { Material: "70% cotton, 30% polyester", Fit: "Regular", Care: "Machine wash cold" },
    sales: 85,
    views: 950,
    variants: [
      { sku: "SK-ADI-HOODIE-M-BLK", title: "Black / M", color: "Black", size: "M", stock: 22 },
      { sku: "SK-ADI-HOODIE-L-GRY", title: "Grey / L", color: "Grey", size: "L", stock: 11 },
      { sku: "SK-ADI-HOODIE-XL-NVY", title: "Navy / XL", color: "Navy", size: "XL", stock: 4 },
    ],
    reviews: [{ rating: 4, title: "Warm and well made", body: "Fabric is thick and the fit is as described." }],
  },
  {
    name: "Classic Cotton Crew T-Shirt",
    slug: "classic-cotton-crew-t-shirt",
    sku: "SK-SHOP-TSHIRT",
    description:
      "Everyday 100% combed cotton T-shirt with a neat crew neck and double-stitched hems. Soft, breathable and easy to pair with anything.",
    category: "mens-fashion",
    brand: "Adidas",
    price: 65000,
    discountPrice: 52000,
    featured: false,
    weightGrams: 180,
    specifications: { Material: "100% combed cotton", Fit: "Regular", Neckline: "Crew" },
    sales: 410,
    views: 3000,
    variants: [
      { sku: "SK-SHOP-TSHIRT-M-WHT", title: "White / M", color: "White", size: "M", stock: 60 },
      { sku: "SK-SHOP-TSHIRT-L-BLK", title: "Black / L", color: "Black", size: "L", stock: 45 },
      { sku: "SK-SHOP-TSHIRT-XL-BLU", title: "Blue / XL", color: "Blue", size: "XL", stock: 28 },
    ],
    reviews: [{ rating: 5, title: "Great basics", body: "Bought three. Good quality cotton, no shrinkage after washing." }],
  },
  {
    name: "Women's Floral Wrap Midi Dress",
    slug: "womens-floral-wrap-midi-dress",
    sku: "SK-SHOP-DRESS",
    description:
      "Flowing midi dress with a flattering wrap front, tie waist and soft floral print. Lightweight fabric for warm days and special occasions.",
    category: "womens-fashion",
    brand: null,
    price: 185000,
    discountPrice: 149000,
    featured: true,
    weightGrams: 320,
    specifications: { Material: "Viscose blend", Length: "Midi", Sleeve: "Short", Care: "Hand wash" },
    sales: 160,
    views: 2100,
    variants: [
      { sku: "SK-SHOP-DRESS-S-FLORAL", title: "Floral / S", color: "Multi", size: "S", stock: 16 },
      { sku: "SK-SHOP-DRESS-M-FLORAL", title: "Floral / M", color: "Multi", size: "M", stock: 12 },
      { sku: "SK-SHOP-DRESS-L-FLORAL", title: "Floral / L", color: "Multi", size: "L", stock: 3 },
    ],
    reviews: [{ rating: 5, title: "Absolutely lovely", body: "Fits perfectly and the fabric feels nice and breezy." }],
  },
  {
    name: "FreshHome Blender 1.5L",
    slug: "freshhome-blender-1-5l",
    sku: "SK-FH-BLENDER",
    description:
      "Powerful 700W kitchen blender with a 1.5-litre glass jar, stainless steel blades and two speeds plus pulse. Great for smoothies and sauces.",
    category: "home-kitchen",
    brand: "FreshHome",
    price: 195000,
    discountPrice: 165000,
    featured: false,
    weightGrams: 2400,
    specifications: { Power: "700W", Capacity: "1.5L", Jar: "Glass", Speeds: "2 + pulse" },
    sales: 75,
    views: 700,
    variants: [{ sku: "SK-FH-BLENDER-1.5L", title: "1.5L / Silver", color: "Silver", stock: 13 }],
    reviews: [{ rating: 4, title: "Does the job", body: "Crushes ice well. A bit loud but powerful." }],
  },
  {
    name: "FreshHome Non-Stick Cookware Set (5 pcs)",
    slug: "freshhome-non-stick-cookware-set",
    sku: "SK-FH-COOK5",
    description:
      "Five-piece non-stick cookware set including frying pan, saucepan, stock pot and two lids. Durable granite coating with stay-cool handles.",
    category: "home-kitchen",
    brand: "FreshHome",
    price: 340000,
    discountPrice: 299000,
    featured: true,
    weightGrams: 4200,
    specifications: { Pieces: "5", Coating: "Granite non-stick", "Oven safe": "Up to 200°C" },
    sales: 60,
    views: 610,
    variants: [{ sku: "SK-FH-COOK5-GRY", title: "Grey", color: "Grey", stock: 10 }],
    reviews: [],
  },
  {
    name: "LG 43\" Full HD Smart TV",
    slug: "lg-43-full-hd-smart-tv",
    sku: "SK-LG-TV43",
    description:
      "43-inch Full HD LED smart television with webOS, built-in streaming apps and dynamic colour enhancement. Two HDMI and two USB ports.",
    category: "electronics",
    brand: "LG",
    price: 1450000,
    discountPrice: 1299000,
    featured: false,
    weightGrams: 7300,
    specifications: { Size: "43 inch", Resolution: "1920 x 1080", OS: "webOS", Ports: "2x HDMI, 2x USB" },
    sales: 35,
    views: 1100,
    variants: [{ sku: "SK-LG-TV43-BLK", title: "43\" / Black", color: "Black", stock: 6 }],
    reviews: [{ rating: 4, title: "Good picture", body: "Smart features are easy to use. Sound is average without a bar." }],
  },
  {
    name: "Nivea Nourishing Body Lotion 400ml",
    slug: "nivea-nourishing-body-lotion-400ml",
    sku: "SK-NIV-LOTION",
    description:
      "Rich body lotion with deep moisturising serum for 48-hour hydration. Absorbs quickly and leaves skin soft and smooth.",
    category: "beauty-personal-care",
    brand: "Nivea",
    price: 32000,
    discountPrice: 27500,
    featured: false,
    weightGrams: 440,
    specifications: { Volume: "400ml", Skin: "Normal to dry", Hydration: "48 hours" },
    sales: 520,
    views: 2800,
    variants: [{ sku: "SK-NIV-LOTION-400", title: "400ml", stock: 80 }],
    reviews: [{ rating: 5, title: "My favourite", body: "Non-greasy and keeps my skin hydrated all day." }],
  },
  {
    name: "Nivea Radiance Facial Cleanser",
    slug: "nivea-radiance-facial-cleanser",
    sku: "SK-NIV-CLEANSER",
    description:
      "Gentle daily facial cleanser that removes dirt, oil and makeup without drying. Enriched with vitamin C for a fresh, radiant look.",
    category: "beauty-personal-care",
    brand: "Nivea",
    price: 45000,
    discountPrice: null,
    featured: false,
    weightGrams: 220,
    specifications: { Volume: "150ml", Skin: "All skin types", Use: "Morning and evening" },
    sales: 140,
    views: 900,
    variants: [{ sku: "SK-NIV-CLEANSER-150", title: "150ml", stock: 33 }],
    reviews: [],
  },
  {
    name: "FreshHome Long Grain Rice 5kg",
    slug: "freshhome-long-grain-rice-5kg",
    sku: "SK-FH-RICE5",
    description:
      "Aromatic long-grain parboiled rice that cooks fluffy and separate. Cleaned, sorted and packed in a resealable 5kg bag.",
    category: "groceries",
    brand: "FreshHome",
    price: 78000,
    discountPrice: 69000,
    featured: false,
    weightGrams: 5000,
    specifications: { Weight: "5kg", Type: "Long grain parboiled", Origin: "East Africa" },
    sales: 600,
    views: 1700,
    variants: [{ sku: "SK-FH-RICE5-KG", title: "5kg", stock: 120 }],
    reviews: [{ rating: 4, title: "Good rice", body: "Cooks nicely and tastes fresh. Good price for 5kg." }],
  },
  {
    name: "Sony Portable Bluetooth Speaker",
    slug: "sony-portable-bluetooth-speaker",
    sku: "SK-SON-SPEAKER",
    description:
      "Compact waterproof Bluetooth speaker with extra bass, 16-hour battery and a built-in strap. Pair two speakers for stereo sound.",
    category: "audio-wearables",
    brand: "Sony",
    price: 310000,
    discountPrice: null,
    featured: false,
    weightGrams: 690,
    specifications: { Battery: "16 hours", Water: "IP67", Bluetooth: "5.3", Weight: "690g" },
    sales: 70,
    views: 1200,
    variants: [
      { sku: "SK-SON-SPEAKER-BLK", title: "Black", color: "Black", stock: 15 },
      { sku: "SK-SON-SPEAKER-BLU", title: "Blue", color: "Blue", stock: 2 },
    ],
    reviews: [],
  },
  {
    name: "Adidas Ultralight Running Cap",
    slug: "adidas-ultralight-running-cap",
    sku: "SK-ADI-CAP",
    description:
      "Breathable running cap with moisture-wicking sweatband, adjustable back strap and reflective logo for low-light runs.",
    category: "mens-fashion",
    brand: "Adidas",
    price: 90000,
    discountPrice: 72000,
    featured: false,
    weightGrams: 110,
    specifications: { Material: "Recycled polyester", Closure: "Adjustable strap", Fit: "One size" },
    sales: 65,
    views: 400,
    variants: [{ sku: "SK-ADI-CAP-BLK", title: "Black / One size", color: "Black", stock: 27 }],
    reviews: [],
  },
  {
    name: "Women's Canvas Tote Bag",
    slug: "womens-canvas-tote-bag",
    sku: "SK-SHOP-TOTE",
    description:
      "Roomy canvas tote bag with reinforced straps, an inner zip pocket and a magnetic closure. Practical for shopping, work and the beach.",
    category: "womens-fashion",
    brand: null,
    price: 95000,
    discountPrice: 82000,
    featured: false,
    weightGrams: 360,
    specifications: { Material: "12oz canvas", Size: "38 x 36 x 12 cm", Pockets: "1 inner zip" },
    sales: 110,
    views: 980,
    variants: [
      { sku: "SK-SHOP-TOTE-BEIGE", title: "Beige", color: "Beige", stock: 19 },
      { sku: "SK-SHOP-TOTE-BLK", title: "Black", color: "Black", stock: 9 },
    ],
    reviews: [],
  },
  {
    name: "Tecno Camon 20 Pro",
    slug: "tecno-camon-20-pro",
    sku: "SK-TEC-CAM20P",
    description:
      "Camera-first smartphone with a 64MP RGBW sensor, 6.67-inch AMOLED display and 33W fast charging. Stylish leather-textured back.",
    category: "smartphones",
    brand: "Tecno",
    price: 1150000,
    discountPrice: null,
    featured: false,
    weightGrams: 195,
    specifications: { Display: "6.67\" AMOLED", Camera: "64MP", Battery: "5000mAh", Charging: "33W" },
    sales: 65,
    views: 1150,
    variants: [
      { sku: "SK-TEC-CAM20P-256-BLK", title: "256GB / Predawn Black", color: "Black", storageCapacity: "256GB", stock: 8 },
      { sku: "SK-TEC-CAM20P-256-SER", title: "256GB / Serenity Blue", color: "Blue", storageCapacity: "256GB", stock: 1, priceOverride: 1190000 },
    ],
    reviews: [],
  },
];

const DELIVERY_METHODS = [
  {
    code: "STANDARD",
    name: "Standard Delivery",
    description: "Delivered in 1–3 working days by our partner riders.",
    baseFee: 5000,
    perKgFee: 1000,
    freeThreshold: 200000,
    estimatedMinDays: 1,
    estimatedMaxDays: 3,
    sortOrder: 1,
  },
  {
    code: "EXPRESS",
    name: "Express Delivery",
    description: "Same-day or next-day delivery in Kampala and surrounding areas.",
    baseFee: 12000,
    perKgFee: 1500,
    freeThreshold: 500000,
    estimatedMinDays: 1,
    estimatedMaxDays: 1,
    sortOrder: 2,
  },
];

const DELIVERY_ZONES = [
  { name: "Kampala Metro", districts: ["Kampala", "Wakiso", "Mukono"], feeOverride: 4000 },
  { name: "Central", districts: ["Mpigi", "Masaka", "Mityana", "Luweero"], feeOverride: null },
  { name: "Eastern", districts: ["Jinja", "Mbale", "Tororo", "Soroti"], feeOverride: null },
  { name: "Northern", districts: ["Gulu", "Lira", "Kitgum", "Arua"], feeOverride: 8000 },
  { name: "Western", districts: ["Mbarara", "Fort Portal", "Kasese", "Hoima", "Masindi"], feeOverride: 8000 },
];

const STORE_SETTINGS = {
  siteName: "ShopKart",
  description: "Uganda's online store for smartphones, laptops, fashion, home essentials and more.",
  contactEmail: "support@shopkart.ug",
  contactPhone: "+256700000000",
  contactAddress: "Kampala, Uganda",
  operatingStatus: "OPEN",
  currency: "UGX",
  taxRateBps: 0,
  guestCheckoutEnabled: true,
  returnWindowDays: 7,
  codMaxAmount: 2000000,
  paymentMethodsEnabled: ["MTN_MOBILE_MONEY", "AIRTEL_MONEY", "CARD", "BANK_TRANSFER", "CASH_ON_DELIVERY"],
};

const SUPPLIERS = [
  { name: "Kampala Tech Distributors", contactName: "Peter Ssemakula", email: "sales@kampalatech.ug", phone: "+256772100001", address: "Plot 12, Kampala Road, Kampala" },
  { name: "Nile Fashion Wholesale", contactName: "Grace Atim", email: "orders@nilefashion.ug", phone: "+256772100002", address: "Warehouse 4, Ntinda, Kampala" },
  { name: "FreshHome Supplies Ltd", contactName: "John Mugisha", email: "supply@freshhome.ug", phone: "+256772100003", address: "Plot 7, Industrial Area, Kampala" },
];

const CONTENT_PAGES = [
  {
    slug: "about-us",
    title: "About ShopKart",
    metaTitle: "About ShopKart",
    metaDescription: "Learn more about ShopKart, Uganda's online store for everyday essentials.",
    body: "# About ShopKart\n\nShopKart is Uganda's trusted online store for smartphones, laptops, fashion, home essentials, beauty and groceries. We combine genuine products, fair prices and fast nationwide delivery.\n\n## Our promise\n\n- 100% genuine products sourced from authorised suppliers\n- Secure payments including mobile money, cards and cash on delivery\n- Delivery across all regions of Uganda\n- Friendly customer support and a 7-day return window",
  },
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    metaTitle: "Privacy Policy",
    metaDescription: "How ShopKart collects, uses and protects your personal information.",
    body: "# Privacy Policy\n\nWe collect only the information needed to process your orders and improve your shopping experience. We never sell your personal data.\n\n## What we collect\n\n- Contact details such as name, email address, phone number and delivery address\n- Order and payment history\n- Device and usage information\n\n## How we use it\n\nWe use your information to fulfil orders, provide customer support, prevent fraud and send service notifications. You can opt out of marketing messages at any time from your account preferences.",
  },
  {
    slug: "terms-of-service",
    title: "Terms of Service",
    metaTitle: "Terms of Service",
    metaDescription: "The terms that govern your use of ShopKart.",
    body: "# Terms of Service\n\nBy using ShopKart you agree to these terms.\n\n## Orders and payments\n\nAll orders are subject to availability and confirmation of payment. Prices are shown in Ugandan Shillings (UGX) and include applicable taxes.\n\n## Accounts\n\nYou are responsible for keeping your login details secure. Notify us immediately if you suspect unauthorised access to your account.",
  },
  {
    slug: "shipping-policy",
    title: "Shipping Policy",
    metaTitle: "Shipping Policy",
    metaDescription: "Delivery times, fees and coverage for ShopKart orders.",
    body: "# Shipping Policy\n\nStandard delivery takes 1–3 working days and express delivery is available in Kampala Metro. Delivery fees start from UGX 5,000 and depend on your location and order weight.\n\nOrders are dispatched after payment confirmation (or immediately for cash on delivery). You will receive a tracking number as soon as your parcel leaves our warehouse.",
  },
  {
    slug: "returns-policy",
    title: "Returns & Refunds Policy",
    metaTitle: "Returns & Refunds Policy",
    metaDescription: "How to return an item and get a refund on ShopKart.",
    body: "# Returns & Refunds Policy\n\nYou may request a return within 7 days of delivery if an item is damaged, defective, or not as described. Items must be unused and returned in their original packaging.\n\nOnce we receive and inspect the item, refunds are processed to your original payment method within 3–5 working days. Delivery fees are non-refundable unless the item was faulty or incorrect.",
  },
];

const FAQS = [
  { question: "How do I place an order on ShopKart?", answer: "Add products to your cart, proceed to checkout, enter your delivery details and choose a payment method. You will receive a confirmation message as soon as your order is placed.", category: "Orders", sortOrder: 1 },
  { question: "Which payment methods do you accept?", answer: "We accept MTN Mobile Money, Airtel Money, Visa/Mastercard debit and credit cards, bank transfer and cash on delivery for eligible orders.", category: "Payments", sortOrder: 2 },
  { question: "How long does delivery take?", answer: "Standard delivery takes 1–3 working days. Express delivery in Kampala Metro is same-day or next-day depending on the time of order.", category: "Delivery", sortOrder: 3 },
  { question: "How much does delivery cost?", answer: "Delivery fees start from UGX 5,000 and are calculated from your location and order weight. Orders above UGX 200,000 qualify for free standard delivery.", category: "Delivery", sortOrder: 4 },
  { question: "Can I return an item?", answer: "Yes. You can request a return within 7 days of delivery for damaged, defective or incorrect items. Visit your order page and choose 'Request return', or contact support.", category: "Returns", sortOrder: 5 },
  { question: "How do I track my order?", answer: "If you have an account, open the order in 'My Orders' to see live status updates. Guest shoppers can track using the order number and email address on our Track Order page.", category: "Orders", sortOrder: 6 },
  { question: "Do I need an account to check out?", answer: "No. Guest checkout is available. You will receive an email with your order tracking details so you can follow your delivery without creating an account.", category: "Orders", sortOrder: 7 },
  { question: "How do I contact customer support?", answer: "Use the Contact page to send us a message, or email support@shopkart.ug. Signed-in customers can also follow up on tickets from the Support section of their account.", category: "Support", sortOrder: 8 },
];

async function seedCommerceOps() {
  for (const method of DELIVERY_METHODS) {
    const data = {
      name: method.name,
      description: method.description,
      baseFee: method.baseFee,
      perKgFee: method.perKgFee,
      freeThreshold: method.freeThreshold,
      estimatedMinDays: method.estimatedMinDays,
      estimatedMaxDays: method.estimatedMaxDays,
      isActive: true,
      sortOrder: method.sortOrder,
    };
    await prisma.deliveryMethod.upsert({
      where: { code: method.code },
      update: data,
      create: { code: method.code, ...data },
    });
  }
  for (const zone of DELIVERY_ZONES) {
    const data = { districts: zone.districts, feeOverride: zone.feeOverride, isActive: true };
    await prisma.deliveryZone.upsert({
      where: { name: zone.name },
      update: data,
      create: { name: zone.name, ...data },
    });
  }
  for (const [key, value] of Object.entries(STORE_SETTINGS)) {
    await prisma.siteSetting.upsert({
      where: { key },
      update: {},
      create: { key, value },
    });
  }
  for (const supplier of SUPPLIERS) {
    const existing = await prisma.supplier.findFirst({ where: { name: supplier.name } });
    if (existing) {
      await prisma.supplier.update({ where: { id: existing.id }, data: { ...supplier, isActive: true } });
    } else {
      await prisma.supplier.create({ data: { ...supplier, isActive: true } });
    }
  }
  for (const page of CONTENT_PAGES) {
    await prisma.contentPage.upsert({
      where: { slug: page.slug },
      update: {
        title: page.title,
        body: page.body,
        metaTitle: page.metaTitle,
        metaDescription: page.metaDescription,
      },
      create: { ...page, isPublished: true },
    });
  }
  for (const faq of FAQS) {
    const existing = await prisma.faq.findFirst({ where: { question: faq.question } });
    if (existing) {
      await prisma.faq.update({
        where: { id: existing.id },
        data: { answer: faq.answer, category: faq.category, sortOrder: faq.sortOrder, isActive: true },
      });
    } else {
      await prisma.faq.create({ data: { ...faq, isActive: true } });
    }
  }
  const riderUser = await upsertUser({
    fullName: "Moses Kato",
    email: "rider@shopkart.ug",
    phone: "+256700000010",
    password: "Rider#ShopKart2026",
    roles: ["DELIVERY_PERSONNEL"],
  });
  const riderData = {
    fullName: "Moses Kato",
    phone: "+256700000010",
    vehicleType: "Motorcycle",
    vehiclePlate: "UFD 123A",
    zone: "Kampala Metro",
    isActive: true,
  };
  const existingRider = await prisma.rider.findUnique({ where: { userId: riderUser.id } });
  if (existingRider) {
    await prisma.rider.update({ where: { id: existingRider.id }, data: riderData });
  } else {
    await prisma.rider.create({ data: { ...riderData, userId: riderUser.id } });
  }
}

const COUPONS = [
  { code: "WELCOME10", description: "10% off your first order (max UGX 50,000)", type: "PERCENT", value: 10, maxDiscount: 50000, minSubtotal: 100000, maxUses: 1000, perUserLimit: 1, active: true },
  { code: "SAVE20K", description: "UGX 20,000 off orders above UGX 150,000", type: "FIXED", value: 20000, minSubtotal: 150000, maxUses: 500, perUserLimit: 3, active: true },
  { code: "EXPIRED10", description: "Expired test coupon", type: "PERCENT", value: 10, endsAt: new Date("2025-01-31T23:59:59Z"), active: true },
  { code: "INACTIVE50", description: "Disabled test coupon", type: "PERCENT", value: 50, active: false },
];

const SELLER_AGREEMENT_VERSION = "2026-12-v1";

const SELLER_PRODUCTS = [
  {
    name: "Nile 20,000mAh Fast Charge Power Bank",
    slug: "nile-20000mah-fast-charge-power-bank",
    sku: "NILE-PB20K",
    description:
      "High-capacity power bank with 22.5W fast charging, dual USB-A and USB-C ports, and a digital battery indicator. Charges a smartphone up to four times.",
    category: "audio-wearables",
    brand: "Samsung",
    price: 165000,
    discountPrice: 145000,
    weightGrams: 420,
    specifications: { Capacity: "20,000mAh", Output: "22.5W max", Ports: "2x USB-A, 1x USB-C" },
    variants: [
      { sku: "NILE-PB20K-BLK", title: "Midnight Black", color: "Black", stock: 35 },
      { sku: "NILE-PB20K-BLU", title: "Ocean Blue", color: "Blue", stock: 12 },
    ],
  },
  {
    name: "Nile Everyday Canvas Backpack",
    slug: "nile-everyday-canvas-backpack",
    sku: "NILE-BAG01",
    description:
      "Durable water-resistant canvas backpack with a padded 15.6-inch laptop sleeve, anti-theft back pocket and breathable shoulder straps for daily commutes.",
    category: "mens-fashion",
    brand: null,
    price: 120000,
    discountPrice: 98000,
    weightGrams: 620,
    specifications: { Material: "Water-resistant canvas", Laptop: "Up to 15.6 inch", Capacity: "22L" },
    variants: [
      { sku: "NILE-BAG01-GRY", title: "Charcoal Grey", color: "Grey", stock: 20 },
      { sku: "NILE-BAG01-OLV", title: "Olive", color: "Green", stock: 8 },
    ],
  },
];

async function seedMarketplace({ categoryIds, brandIds }) {
  const sellerUser = await upsertUser({
    fullName: "Sarah Nalubega",
    email: "seller@shopkart.ug",
    phone: "+256700000020",
    password: "Seller#ShopKart2026",
    roles: ["CUSTOMER", "SELLER"],
  });
  const sellerData = {
    businessName: "Nile Gadgets & Style",
    slug: "nile-gadgets-style",
    businessType: "Sole proprietorship",
    description:
      "Kampala-based seller of trusted mobile accessories and everyday bags. All items are checked before dispatch and delivered nationwide.",
    businessPhone: "+256700000020",
    businessEmail: "orders@nilegadgets.ug",
    businessAddress: "Plot 18, Nasser Road, Kampala",
    district: "Kampala",
    city: "Kampala",
    categoryFocus: "Mobile accessories, Bags",
    status: "APPROVED",
    reviewedById: null,
    reviewedAt: new Date(),
    approvedAt: new Date(),
    agreementVersion: SELLER_AGREEMENT_VERSION,
    agreementAcceptedAt: new Date(),
  };
  const existingSeller = await prisma.seller.findUnique({ where: { userId: sellerUser.id } });
  const seller = existingSeller
    ? await prisma.seller.update({
        where: { id: existingSeller.id },
        data: sellerData,
      })
    : await prisma.seller.create({ data: { ...sellerData, userId: sellerUser.id } });

  await prisma.sellerDocument.deleteMany({ where: { sellerId: seller.id } });
  await prisma.sellerDocument.createMany({
    data: [
      {
        sellerId: seller.id,
        type: "BUSINESS_REGISTRATION",
        title: "Business registration certificate",
        fileUrl: "https://picsum.photos/seed/nile-doc-reg/900/1200",
        verified: true,
      },
      {
        sellerId: seller.id,
        type: "TRADING_LICENSE",
        title: "KCCA trading licence",
        fileUrl: "https://picsum.photos/seed/nile-doc-licence/900/1200",
        verified: true,
      },
    ],
  });

  await prisma.sellerPayoutAccount.upsert({
    where: { sellerId: seller.id },
    update: {
      provider: "MTN_MOBILE_MONEY",
      accountName: "Sarah Nalubega",
      accountNumber: "+256700000020",
      verified: true,
      verifiedAt: new Date(),
    },
    create: {
      sellerId: seller.id,
      provider: "MTN_MOBILE_MONEY",
      accountName: "Sarah Nalubega",
      accountNumber: "+256700000020",
      verified: true,
      verifiedAt: new Date(),
    },
  });

  const defaultRule = await prisma.sellerCommissionRule.findFirst({
    where: { sellerId: null, categoryId: null },
  });
  if (!defaultRule) {
    await prisma.sellerCommissionRule.create({
      data: { rate: 10, isActive: true, note: "Default marketplace commission" },
    });
  }

  for (const p of SELLER_PRODUCTS) {
    const categoryId = categoryIds.get(p.category);
    if (!categoryId) continue;
    const brandId = p.brand ? brandIds.get(p.brand) : null;
    const currentPrice = p.discountPrice ?? p.price;
    const productData = {
      name: p.name,
      sku: p.sku,
      description: p.description,
      categoryId,
      brandId,
      price: p.price,
      discountPrice: p.discountPrice ?? null,
      currentPrice,
      status: "ACTIVE",
      sellerId: seller.id,
      approvalStatus: "APPROVED",
      approvedAt: new Date(),
      submittedAt: new Date(),
      rejectionReason: null,
      weightGrams: p.weightGrams,
      specifications: p.specifications,
    };
    const product = await prisma.product.upsert({
      where: { slug: p.slug },
      update: productData,
      create: { ...productData, slug: p.slug, publishedAt: new Date() },
    });
    await prisma.productImage.deleteMany({ where: { productId: product.id } });
    await prisma.productImage.createMany({
      data: [0, 1, 2].map((i) => ({
        productId: product.id,
        url: `https://picsum.photos/seed/${p.slug}-${i + 1}/800/800`,
        alt: `${p.name} image ${i + 1}`,
        sortOrder: i,
        isPrimary: i === 0,
      })),
    });
    for (const v of p.variants) {
      await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {
          productId: product.id,
          title: v.title,
          color: v.color ?? null,
          size: v.size ?? null,
          storageCapacity: v.storageCapacity ?? null,
          priceOverride: v.priceOverride ?? null,
          stockQuantity: v.stock,
          isActive: true,
        },
        create: {
          productId: product.id,
          sku: v.sku,
          title: v.title,
          color: v.color ?? null,
          size: v.size ?? null,
          storageCapacity: v.storageCapacity ?? null,
          priceOverride: v.priceOverride ?? null,
          stockQuantity: v.stock,
          isActive: true,
        },
      });
    }
  }
  return { seller, sellerUser };
}

async function main() {
  await syncRbac();

  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@shopkart.ug";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Admin#ShopKart2026";
  const customerEmail = process.env.SEED_CUSTOMER_EMAIL ?? "customer@shopkart.ug";
  const customerPassword = process.env.SEED_CUSTOMER_PASSWORD ?? "Customer#ShopKart2026";

  const admin = await upsertUser({
    fullName: "ShopKart Administrator",
    email: adminEmail,
    phone: "+256700000001",
    password: adminPassword,
    roles: ["SUPER_ADMIN", "ADMINISTRATOR"],
  });
  const customer = await upsertUser({
    fullName: "Amina Nakato",
    email: customerEmail,
    phone: "+256700000002",
    password: customerPassword,
    roles: ["CUSTOMER"],
  });
  const reviewerTwo = await upsertUser({
    fullName: "Daniel Okello",
    email: "daniel@shopkart.ug",
    phone: "+256700000003",
    password: "Daniel#ShopKart2026",
    roles: ["CUSTOMER"],
  });

  const categoryIds = new Map();
  for (const c of CATEGORIES) {
    const parentId = c.parent ? categoryIds.get(c.parent) : null;
    const record = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { name: c.name, parentId, sortOrder: c.sortOrder ?? 0, imageUrl: `https://picsum.photos/seed/cat-${c.slug}/400/300` },
      create: { name: c.name, slug: c.slug, parentId, sortOrder: c.sortOrder ?? 0, imageUrl: `https://picsum.photos/seed/cat-${c.slug}/400/300` },
    });
    categoryIds.set(c.slug, record.id);
  }

  const brandIds = new Map();
  for (const name of BRANDS) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const record = await prisma.brand.upsert({
      where: { slug },
      update: { name, logoUrl: `https://picsum.photos/seed/brand-${slug}/200/200` },
      create: { name, slug, logoUrl: `https://picsum.photos/seed/brand-${slug}/200/200` },
    });
    brandIds.set(name, record.id);
  }

  for (const p of PRODUCTS) {
    const categoryId = categoryIds.get(p.category);
    const brandId = p.brand ? brandIds.get(p.brand) : null;
    if (!categoryId) throw new Error(`Unknown category ${p.category}`);
    const currentPrice = p.discountPrice ?? p.price;

    const product = await prisma.product.upsert({
      where: { slug: p.slug },
      update: {
        name: p.name,
        sku: p.sku,
        description: p.description,
        categoryId,
        brandId,
        price: p.price,
        discountPrice: p.discountPrice,
        currentPrice,
        status: "ACTIVE",
        isFeatured: p.featured,
        weightGrams: p.weightGrams,
        dimensions: p.dimensions ?? undefined,
        specifications: p.specifications ?? undefined,
        salesCount: p.sales,
        viewCount: p.views,
      },
      create: {
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        description: p.description,
        categoryId,
        brandId,
        price: p.price,
        discountPrice: p.discountPrice,
        currentPrice,
        status: "ACTIVE",
        isFeatured: p.featured,
        weightGrams: p.weightGrams,
        dimensions: p.dimensions ?? undefined,
        specifications: p.specifications ?? undefined,
        salesCount: p.sales,
        viewCount: p.views,
        publishedAt: new Date(),
      },
    });

    await prisma.productImage.deleteMany({ where: { productId: product.id } });
    await prisma.productImage.createMany({
      data: [0, 1, 2].map((i) => ({
        productId: product.id,
        url: `https://picsum.photos/seed/${p.slug}-${i + 1}/800/800`,
        alt: `${p.name} image ${i + 1}`,
        sortOrder: i,
        isPrimary: i === 0,
      })),
    });

    for (const v of p.variants) {
      await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {
          productId: product.id,
          title: v.title,
          size: v.size ?? null,
          color: v.color ?? null,
          storageCapacity: v.storageCapacity ?? null,
          priceOverride: v.priceOverride ?? null,
          stockQuantity: v.stock,
          isActive: true,
        },
        create: {
          productId: product.id,
          sku: v.sku,
          title: v.title,
          size: v.size ?? null,
          color: v.color ?? null,
          storageCapacity: v.storageCapacity ?? null,
          priceOverride: v.priceOverride ?? null,
          stockQuantity: v.stock,
          isActive: true,
        },
      });
    }

    const reviewers = [customer, reviewerTwo];
    let total = 0;
    let count = 0;
    for (let i = 0; i < (p.reviews?.length ?? 0); i += 1) {
      const review = p.reviews[i];
      const user = reviewers[i % reviewers.length];
      await prisma.review.upsert({
        where: { productId_userId: { productId: product.id, userId: user.id } },
        update: { rating: review.rating, title: review.title, body: review.body, status: "APPROVED" },
        create: { productId: product.id, userId: user.id, rating: review.rating, title: review.title, body: review.body, status: "APPROVED" },
      });
      total += review.rating;
      count += 1;
    }
    if (count > 0) {
      await prisma.product.update({
        where: { id: product.id },
        data: { ratingAvg: Math.round((total / count) * 100) / 100, ratingCount: count },
      });
    }
  }

  for (const c of COUPONS) {
    await prisma.coupon.upsert({
      where: { code: c.code },
      update: {
        description: c.description,
        type: c.type,
        value: c.value,
        maxDiscount: c.maxDiscount ?? null,
        minSubtotal: c.minSubtotal ?? null,
        maxUses: c.maxUses ?? null,
        perUserLimit: c.perUserLimit ?? null,
        startsAt: c.startsAt ?? null,
        endsAt: c.endsAt ?? null,
        isActive: c.active,
      },
      create: {
        code: c.code,
        description: c.description,
        type: c.type,
        value: c.value,
        maxDiscount: c.maxDiscount ?? null,
        minSubtotal: c.minSubtotal ?? null,
        maxUses: c.maxUses ?? null,
        perUserLimit: c.perUserLimit ?? null,
        startsAt: c.startsAt ?? null,
        endsAt: c.endsAt ?? null,
        isActive: c.active,
      },
    });
  }

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const HERO_BANNERS = [
    {
      id: "hero-offer-season-sale",
      type: "OFFER",
      theme: "orange",
      eyebrow: "Limited-time offer",
      title: "December Mega Sale",
      subtitle:
        "Save big on smartphones, laptops, fashion and home essentials. Genuine products with fast delivery across Uganda.",
      offerText: "Up to 20% off selected products",
      discountPercent: 20,
      imageDesktopUrl: "https://picsum.photos/seed/hero-offer-desktop/1600/900",
      imageMobileUrl: "https://picsum.photos/seed/hero-offer-mobile/900/1100",
      imageAlt: "December Mega Sale promotion",
      ctaLabel: "Shop Deals",
      ctaUrl: "/deals",
      startsAt: new Date(now - 2 * day),
      endsAt: new Date(now + 5 * day),
      isActive: true,
      displayOrder: 1,
      countdownEnabled: true,
    },
    {
      id: "hero-new-arrivals",
      type: "NEW_ARRIVALS",
      theme: "slate",
      eyebrow: "New arrivals",
      title: "Fresh Tech Just Landed",
      subtitle:
        "Be first to own the newest smartphones, audio gear and smart gadgets added to ShopKart this week.",
      offerText: "New this week",
      discountPercent: null,
      imageDesktopUrl: "https://picsum.photos/seed/hero-new-desktop/1600/900",
      imageMobileUrl: "https://picsum.photos/seed/hero-new-mobile/900/1100",
      imageAlt: "New arrivals at ShopKart",
      ctaLabel: "Explore New Arrivals",
      ctaUrl: "/new-arrivals",
      startsAt: new Date(now - 2 * day),
      endsAt: new Date(now + 30 * day),
      isActive: true,
      displayOrder: 2,
      countdownEnabled: false,
    },
    {
      id: "hero-featured-categories",
      type: "FEATURED_CATEGORIES",
      theme: "emerald",
      eyebrow: "Featured categories",
      title: "Shop Your Favourite Categories",
      subtitle:
        "Electronics, fashion, home and beauty. Discover seasonal collections picked for every Ugandan shopper.",
      offerText: "Seasonal collections live now",
      discountPercent: null,
      imageDesktopUrl: "https://picsum.photos/seed/hero-categories-desktop/1600/900",
      imageMobileUrl: "https://picsum.photos/seed/hero-categories-mobile/900/1100",
      imageAlt: "Featured ShopKart categories",
      ctaLabel: "Explore Categories",
      ctaUrl: "/shop",
      startsAt: new Date(now - 2 * day),
      endsAt: new Date(now + 45 * day),
      isActive: true,
      displayOrder: 3,
      countdownEnabled: false,
    },
  ];
  for (const b of HERO_BANNERS) {
    const data = {
      type: b.type,
      theme: b.theme,
      eyebrow: b.eyebrow,
      title: b.title,
      subtitle: b.subtitle,
      offerText: b.offerText,
      discountPercent: b.discountPercent,
      imageDesktopUrl: b.imageDesktopUrl,
      imageMobileUrl: b.imageMobileUrl,
      imageAlt: b.imageAlt,
      ctaLabel: b.ctaLabel,
      ctaUrl: b.ctaUrl,
      startsAt: b.startsAt,
      endsAt: b.endsAt,
      isActive: b.isActive,
      displayOrder: b.displayOrder,
      countdownEnabled: b.countdownEnabled,
    };
    await prisma.banner.upsert({
      where: { id: b.id },
      update: data,
      create: { id: b.id, ...data },
    });
  }

  await seedCommerceOps();
  await seedMarketplace({ categoryIds, brandIds });

  const [products, variants, coupons, methods, zones, pages, faqs] = await Promise.all([
    prisma.product.count(),
    prisma.productVariant.count(),
    prisma.coupon.count(),
    prisma.deliveryMethod.count(),
    prisma.deliveryZone.count(),
    prisma.contentPage.count(),
    prisma.faq.count(),
  ]);
  console.log(`Seed complete: ${products} products, ${variants} variants, ${coupons} coupons.`);
  console.log(`Commerce ops: ${methods} delivery methods, ${zones} zones, ${pages} pages, ${faqs} FAQs.`);
  console.log(`Admin login: ${admin.email} / ${adminPassword}`);
  console.log(`Customer login: ${customerEmail} / ${customerPassword}`);
  console.log(`Rider login: rider@shopkart.ug / Rider#ShopKart2026`);
  console.log(`Seller login: seller@shopkart.ug / Seller#ShopKart2026`);
  console.log(`Admin user id: ${admin.id}, customer id: ${customer.id}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
