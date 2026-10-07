const express = require('express');
const router = express.Router();
const { authenticate, authorize, requireApprovedSeller } = require('../middleware/auth');
const { upload, resizeImage, resizeImages } = require('../middleware/uploadMiddleware');
const storageService = require('../services/storageService');

// Product images: admins and approved sellers only
const uploaders = [authenticate, authorize('admin', 'superadmin', 'seller'), requireApprovedSeller];

router.post('/single', ...uploaders, upload.single('image'), resizeImage, (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No file uploaded' });
  }

  res.json({
    success: true,
    message: 'Image uploaded successfully',
    url: storageService.getUrl(req.file.filename),
    filename: req.file.filename
  });
});

router.post('/multiple', ...uploaders, upload.array('images', 5), resizeImages, (req, res) => {
  if (!req.body.images || req.body.images.length === 0) {
    return res.status(400).json({ success: false, message: 'No files uploaded' });
  }

  res.json({
    success: true,
    message: 'Images uploaded successfully',
    urls: req.body.images.map(img => storageService.getUrl(img)),
    filenames: req.body.images
  });
});

module.exports = router;
