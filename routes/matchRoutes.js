// routes/matching.js
const express = require('express');
const router = express.Router();
const MatchingService = require('../services/matchingService');
const AffiliateLink = require('../models/affiliateLink');

router.post('/match', async (req, res) => {
  try {
    const result = await MatchingService.matchProducts();
    res.json({ 
      success: true, 
      matchedProducts: result.length,
      matches: result
    });
  } catch (error) {
    console.error('Route error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

router.get('/links/:productId', async (req, res) => {
  try {
    const links = await AffiliateLink.findOne({ productId: req.params.productId });
    res.json({ 
      success: true, 
      links,
      found: !!links
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add a debug route to check data
router.get('/debug', async (req, res) => {
  try {
    const sampleProduct = await Product.findOne();
    const sampleAffiliateItem = await AffiliateItem.findOne();
    
    res.json({
      success: true,
      samples: {
        product: {
          id: sampleProduct._id,
          brand: sampleProduct.brand,
          name: sampleProduct.name,
          composedNameLower: sampleProduct.composedNameLower
        },
        affiliateItem: {
          id: sampleAffiliateItem._id,
          brand: sampleAffiliateItem.brand,
          name: sampleAffiliateItem.name,
          normalizedName: sampleAffiliateItem.normalizedName
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;