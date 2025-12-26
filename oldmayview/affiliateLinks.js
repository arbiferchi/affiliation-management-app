// routes/affiliateLinks.js
const express = require('express');
const router = express.Router();
const AffiliateLink = require('../models/affiliateLink');
const impactService = require('../services/impactService');
const ProductMatcherService = require('../services/productMatcherService');
const { formatDateTime, CURRENT_USER } = require('../datautilis/timeUtils');

router.post('/sync', async (req, res) => {
    const startTime = Date.now();
    const timestamp = formatDateTime();
    const user = req.body.userLogin || CURRENT_USER;
    
    const results = {
        processed: 0,
        matched: 0,
        errors: [],
        matchDetails: []
    };

    try {
        console.log(`[${timestamp}] Starting affiliate link sync`);
        const catalogResults = await impactService.processAllCatalogs();
        
        const totalItems = catalogResults.reduce((sum, result) => 
            sum + (result.success ? result.items.length : 0), 0);
        console.log(`[${timestamp}] Processing ${totalItems} items from ${catalogResults.length} catalogs`);

        const matches = await ProductMatcherService.matchProducts(catalogResults, user);
        results.processed = totalItems;
        results.matched = matches.length;

        if (matches.length > 0) {
            console.log(`[${timestamp}] Updating affiliate links for ${matches.length} matches`);
            
            const bulkOps = matches.map(match => {
                const catalogResult = catalogResults.find(cr => 
                    cr.success && cr.items.some(item => item.id === match.catalogItem.id)
                );
                
                if (!catalogResult) return null;

                const { catalog } = catalogResult;
                return {
                    updateOne: {
                        filter: { productId: match.productId },
                        update: {
                            $addToSet: {
                                affiliateLinks: {
                                    advertiserId: catalog.advertiserId,
                                    advertiserName: catalog.advertiserName,
                                    campaignId: catalog.campaignId,
                                    campaignName: catalog.campaignName,
                                    affiliateLink: match.catalogItem.trackingLink,
                                    catalogItemId: match.catalogItem.id,
                                    price: {
                                        amount: match.catalogItem.price,
                                        currency: match.catalogItem.currency
                                    },
                                    discount: match.catalogItem.discountPercentage || 0,
                                    matchQuality: 1.0,
                                    matchType: match.matchType,
                                    updatedAt: new Date(),
                                    timestamp: timestamp,
                                    user: user
                                }
                            }
                        },
                        upsert: true
                    }
                };
            }).filter(op => op !== null);

            if (bulkOps.length > 0) {
                await AffiliateLink.bulkWrite(bulkOps, { ordered: false });
            }
        }

        const duration = (Date.now() - startTime) / 1000;
        res.json({
            success: true,
            results: {
                processed: results.processed,
                matched: results.matched,
                duration: `${duration.toFixed(2)}s`,
                itemsPerSecond: (results.processed / duration).toFixed(2),
                timestamp: timestamp,
                user: user
            }
        });

    } catch (error) {
        console.error(`[${timestamp}] Sync error:`, error);
        res.status(500).json({
            success: false,
            error: error.message,
            timestamp: timestamp,
            user: user
        });
    }
});

router.get('/', async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      advertiserId,
      campaignId,
      status = 'active',
      sortBy = 'updatedAt',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    const query = { status };
    
    if (advertiserId) {
      query.advertiserId = advertiserId;
    }
    
    if (campaignId) {
      query.campaignId = campaignId;
    }

    // Validate sort parameters
    const validSortFields = ['updatedAt', 'createdAt', 'price.amount'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'updatedAt';
    const order = sortOrder === 'asc' ? 1 : -1;

    const affiliateLinks = await AffiliateLink.find(query)
      .populate('productId', 'name brand category')
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .sort({ [sortField]: order })
      .select('-__v');

    const total = await AffiliateLink.countDocuments(query);

    res.json({
      success: true,
      data: affiliateLinks,
      pagination: {
        currentPage: Number(page),
        totalPages: Math.ceil(total / limit),
        totalItems: total,
        itemsPerPage: Number(limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1
      },
      filters: {
        advertiserId,
        campaignId,
        status
      },
      sorting: {
        field: sortField,
        order: sortOrder
      }
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Update affiliate link status
router.patch('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    // Validate status
    if (!['active', 'inactive', 'pending'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status value'
      });
    }

    const affiliateLink = await AffiliateLink.findByIdAndUpdate(
      id,
      { 
        status,
        updatedAt: new Date()
      },
      { new: true }
    ).populate('productId', 'name brand category');

    if (!affiliateLink) {
      return res.status(404).json({
        success: false,
        error: 'Affiliate link not found'
      });
    }

    res.json({
      success: true,
      data: affiliateLink
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Delete affiliate link
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const affiliateLink = await AffiliateLink.findByIdAndDelete(id);

    if (!affiliateLink) {
      return res.status(404).json({
        success: false,
        error: 'Affiliate link not found'
      });
    }

    res.json({
      success: true,
      message: 'Affiliate link deleted successfully'
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

router.get('/produit', async (req, res) => {
  try {
    const products = await Product.find(); // Fetch all documents
    console.log('Products Retrieved:', products.length); // Log document count
    res.status(200).send({ msg: "all products", products });
  } catch (error) {
    console.error('Error:', error); // Log errors for debugging
    res.status(400).send({ msg: "cannot show users", error });
  }
});

module.exports = router;