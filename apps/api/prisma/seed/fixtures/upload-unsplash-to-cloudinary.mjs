/**
 * Tải ảnh thời trang từ Unsplash API theo 30 danh mục con (trong catalog.ts),
 * upload trực tiếp lên Cloudinary theo thư mục reloop/catalog/<slug>/,
 * và xuất apps/api/prisma/seed/fixtures/image-pool.json gửi TV3.
 *
 * Chạy (từ root repo):
 *   node apps/api/prisma/seed/fixtures/upload-unsplash-to-cloudinary.mjs
 *
 * Không phụ thuộc npm package ngoài (dùng Node.js built-in fetch/crypto/fs).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../../../..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUTPUT_PATH = path.join(__dirname, 'image-pool.json');

const IMAGES_PER_CATEGORY = 7; // 30 * 7 = 210 ảnh (nằm giữa 150-300)

const CATEGORY_QUERIES = [
  ['ao-thun', 'cotton t-shirt fashion'],
  ['ao-so-mi', 'button down shirt fashion'],
  ['ao-polo', 'polo shirt menswear'],
  ['ao-len', 'knit sweater wool fashion'],
  ['ao-kieu', 'women blouse fashion'],
  ['quan-jeans', 'denim jeans pants fashion'],
  ['quan-tay-kaki', 'chino trousers pants fashion'],
  ['quan-short', 'casual shorts fashion'],
  ['quan-the-thao', 'jogger sweatpants athletic'],
  ['dam-du-tiec', 'evening party dress fashion'],
  ['dam-cong-so', 'office midi dress women'],
  ['chan-vay-midi', 'pleated midi skirt fashion'],
  ['chan-vay-ngan', 'mini skirt fashion women'],
  ['ao-khoac-jean', 'denim jean jacket fashion'],
  ['blazer-vest', 'blazer jacket fashion'],
  ['hoodie-sweater', 'hoodie sweatshirt streetwear'],
  ['ao-khoac-gio', 'windbreaker jacket outdoor'],
  ['ao-da-mang-to', 'trench coat wool overcoat'],
  ['giay-sneaker', 'sneakers shoes fashion'],
  ['giay-boot-da', 'leather boots footwear'],
  ['sandal-bup-be', 'sandals flat shoes women'],
  ['tui-tote-vai', 'canvas tote bag minimal'],
  ['tui-deo-cheo', 'crossbody handbag fashion'],
  ['balo-thoi-trang', 'backpack bag fashion'],
  ['mu-non', 'baseball cap hat fashion'],
  ['that-lung-vi', 'leather belt wallet fashion'],
  ['kinh-khan', 'sunglasses scarf fashion'],
  ['denim-patchwork', 'patchwork denim jacket vintage'],
  ['tui-tai-che', 'handmade canvas bag craft'],
  ['ao-custom', 'embroidered vintage shirt'],
];

function loadEnv(filePath) {
  const env = {};
  if (!fs.existsSync(filePath)) return env;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    env[key] = value;
  }
  return env;
}

function parseCloudinaryUrl(url) {
  const m = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(url ?? '');
  if (!m) {
    throw new Error('CLOUDINARY_URL không hợp lệ. Cần dạng cloudinary://<api_key>:<api_secret>@<cloud_name>');
  }
  return { apiKey: m[1], apiSecret: m[2], cloudName: m[3] };
}

function signCloudinary(params, apiSecret) {
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${sorted}${apiSecret}`).digest('hex');
}

async function fetchUnsplashImages(query, accessKey, perPage) {
  const endpoint = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(
    query,
  )}&per_page=${perPage}&orientation=portrait`;

  const res = await fetch(endpoint, {
    headers: {
      Authorization: `Client-ID ${accessKey}`,
      'Accept-Version': 'v1',
    },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Unsplash lỗi ${res.status} (${query}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  return (data.results ?? []).map((item) => item.urls?.regular).filter(Boolean);
}

async function uploadToCloudinary(imageUrl, folder, publicId, creds) {
  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = {
    folder,
    overwrite: 'true',
    public_id: publicId,
    timestamp: String(timestamp),
  };
  const signature = signCloudinary(paramsToSign, creds.apiSecret);

  const form = new FormData();
  form.append('file', imageUrl);
  form.append('api_key', creds.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('signature', signature);
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('overwrite', 'true');

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${creds.cloudName}/image/upload`,
    { method: 'POST', body: form },
  );

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Cloudinary lỗi ${res.status} (${folder}/${publicId}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  // Trả URL tối ưu WebP/auto quality, width 800
  return data.secure_url.replace('/upload/', '/upload/f_auto,q_auto,w_800/');
}

async function main() {
  const env = { ...loadEnv(ENV_PATH), ...process.env };
  const cloudinaryCreds = parseCloudinaryUrl(env.CLOUDINARY_URL);
  const unsplashKey = env.UNSPLASH_ACCESS_KEY;

  if (!unsplashKey) {
    throw new Error('Thiếu UNSPLASH_ACCESS_KEY trong .env');
  }

  let pool = {};
  if (fs.existsSync(OUTPUT_PATH)) {
    pool = JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf8'));
  }

  let totalUploaded = 0;

  for (const [slug, query] of CATEGORY_QUERIES) {
    if (Array.isArray(pool[slug]) && pool[slug].length >= IMAGES_PER_CATEGORY) {
      console.log(`[SKIP] ${slug}: đã có ${pool[slug].length} ảnh`);
      totalUploaded += pool[slug].length;
      continue;
    }

    console.log(`[FETCH] ${slug} <- "${query}"`);
    const urls = await fetchUnsplashImages(query, unsplashKey, IMAGES_PER_CATEGORY);
    const uploadedUrls = [];

    for (let i = 0; i < urls.length; i++) {
      const publicId = String(i + 1).padStart(2, '0');
      const folder = `reloop/catalog/${slug}`;
      try {
        const secureUrl = await uploadToCloudinary(
          urls[i],
          folder,
          publicId,
          cloudinaryCreds,
        );
        uploadedUrls.push(secureUrl);
      } catch (err) {
        console.warn(`  [WARN] Bỏ qua ${slug}/${publicId}: ${err.message}`);
      }
    }

    pool[slug] = uploadedUrls;
    totalUploaded += uploadedUrls.length;
    console.log(`  [OK] ${slug}: ${uploadedUrls.length} ảnh`);

    // Lưu dần sau mỗi danh mục để không mất dữ liệu nếu bị ngắt giữa chừng
    fs.writeFileSync(OUTPUT_PATH, JSON.stringify(pool, null, 2), 'utf8');
  }

  console.log(`\nHOÀN TẤT: ${totalUploaded} ảnh trên ${Object.keys(pool).length} danh mục -> ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error('LỖI:', err);
  process.exit(1);
});
