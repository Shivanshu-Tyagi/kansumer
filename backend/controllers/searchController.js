const searchService = require('../services/searchService');

const suggest = async (req, res, next) => {
  try {
    const data = await searchService.suggest(req.query.q);
    res.json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { suggest };
