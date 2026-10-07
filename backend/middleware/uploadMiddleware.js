const multer = require('multer');
const sharp = require('sharp');
const storageService = require('../services/storageService');

// Configure multer for memory storage
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Not an image! Please upload only images.'), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB max initial upload size
  }
});

/** Resizes/compresses down to under ~500KB, entirely in memory (no local disk assumption — storageService.saveBuffer sends the final buffer wherever STORAGE_PROVIDER points). */
const processImage = async (buffer) => {
  let quality = 80;
  let out = await sharp(buffer)
    .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
    .toFormat('jpeg')
    .jpeg({ quality })
    .toBuffer();

  quality = 70;
  while (out.length > 500 * 1024 && quality > 10) {
    out = await sharp(buffer)
      .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
      .toFormat('jpeg')
      .jpeg({ quality })
      .toBuffer();
    quality -= 10;
  }

  return out;
};

const resizeImage = async (req, res, next) => {
  if (!req.file) return next();

  try {
    const filename = `product-${Date.now()}-${Math.round(Math.random() * 1e9)}.jpeg`;
    const processed = await processImage(req.file.buffer);
    await storageService.saveBuffer(processed, filename, 'image/jpeg');

    req.file.filename = filename;
    next();
  } catch (err) {
    next(err);
  }
};

const resizeImages = async (req, res, next) => {
  if (!req.files || req.files.length === 0) return next();

  req.body.images = [];

  try {
    // Filenames must stay distinguishable even when two files in the same
    // batch land in the same millisecond — index alone (as before) risked
    // colliding with a filename from a previous request at index 0.
    const results = await Promise.all(
      req.files.map(async (file, i) => {
        const filename = `product-${Date.now()}-${i}-${Math.round(Math.random() * 1e9)}.jpeg`;
        const processed = await processImage(file.buffer);
        await storageService.saveBuffer(processed, filename, 'image/jpeg');
        return filename;
      })
    );

    req.body.images.push(...results);
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = {
  upload,
  resizeImage,
  resizeImages
};
