const collectionService = require('../services/collectionService');

const isAdminActor = (req) => req.userType === 'admin' || req.userType === 'superadmin';

/**
 * GET /api/collections
 * Public: active collections only, resolved to their real members — the
 * homepage feed. Admin: every collection, unresolved (list view).
 */
const getCollections = async (req, res, next) => {
  try {
    if (isAdminActor(req)) {
      const collections = await collectionService.getAllCollections();
      return res.json({ success: true, data: collections });
    }
    const collections = await collectionService.getActiveCollections();
    res.json({ success: true, data: collections });
  } catch (error) {
    next(error);
  }
};

/** GET /api/collections/:idOrSlug — single collection, resolved to members. */
const getCollection = async (req, res, next) => {
  try {
    const collection = await collectionService.getCollection(req.params.idOrSlug, { resolve: true });
    if (!collection) return res.status(404).json({ success: false, message: 'Collection not found' });
    if (!isAdminActor(req) && !collection.isActive) {
      return res.status(404).json({ success: false, message: 'Collection not found' });
    }
    res.json({ success: true, data: collection });
  } catch (error) {
    next(error);
  }
};

const createCollection = async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'name is required' });
    const collection = await collectionService.createCollection(req.body);
    res.status(201).json({ success: true, data: collection });
  } catch (error) {
    next(error);
  }
};

const updateCollection = async (req, res, next) => {
  try {
    const collection = await collectionService.updateCollection(req.params.id, req.body);
    if (!collection) return res.status(404).json({ success: false, message: 'Collection not found' });
    res.json({ success: true, data: collection });
  } catch (error) {
    next(error);
  }
};

const deleteCollection = async (req, res, next) => {
  try {
    const collection = await collectionService.deleteCollection(req.params.id);
    if (!collection) return res.status(404).json({ success: false, message: 'Collection not found' });
    res.json({ success: true, message: 'Collection deleted' });
  } catch (error) {
    next(error);
  }
};

const reorderCollections = async (req, res, next) => {
  try {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return res.status(400).json({ success: false, message: 'orderedIds must be a non-empty array' });
    }
    const collections = await collectionService.reorderCollections(orderedIds);
    res.json({ success: true, data: collections });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCollections,
  getCollection,
  createCollection,
  updateCollection,
  deleteCollection,
  reorderCollections,
};
