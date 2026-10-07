const express = require('express');
const router = express.Router();
const searchController = require('../controllers/searchController');

// Public, like product browsing — no auth required.
router.get('/suggest', searchController.suggest);

module.exports = router;
