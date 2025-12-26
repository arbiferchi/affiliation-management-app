const express = require('express');
const router = express.Router();
const ImpactService = require('../services/impactService');
const AffiliateItem = require('../models/affiliateItem');
const AffiliateContract = require('../models/affiliateContract'); 
router.post('/sync/full', async (req, res) => {
  try {
    const catalogs = await ImpactService.fetchCatalogs();
    const results = [];
    
    for (const catalog of catalogs) {
      try {
        const items = await ImpactService.syncCatalog(catalog.id);
        results.push({
          catalogId: catalog.id,
          itemsStored: items.length,
          success: true
        });
      } catch (error) {
        results.push({
          catalogId: catalog.id,
          error: error.message,
          success: false
        });
      }
    }
    
    res.json({ success: true, results });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Sync specific catalog and store items
router.post('/sync/catalog/:catalogId', async (req, res) => {
  try {
    const result = await ImpactService.syncCatalog(req.params.catalogId);
    res.json({
      success: true,
      itemsStored: result.length,
      catalogId: req.params.catalogId
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Fetch and sync contracts
router.post('/sync/contracts', async (req, res) => {
  try {
    const contracts = await ImpactService.fetchContracts();
    res.json({
      success: true,
      contracts: contracts.length,
      timestamp: new Date('2025-01-29 20:51:23').toISOString(),
      user: 'arbiferchi'
    });
  }   catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});


// routes/impactRoutes.js

router.post('/sync/all', async (req, res) => {
  try {
    const startTime = Date.now();
    const result = await ImpactService.syncAll();
    const endTime = Date.now();

    res.json({
      ...result,
      timestamp: '2025-01-31 10:39:13',
      user: 'arbiferchi',
      syncDuration: `${(endTime - startTime) / 1000} seconds`
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: '2025-01-31 10:39:13',
      user: 'arbiferchi'
    });
  }
});

// Add a quick status check route
router.get('/sync/status', async (req, res) => {
  try {
    const [contractCount, itemCount] = await Promise.all([
      AffiliateContract.countDocuments(),
      AffiliateItem.countDocuments()
    ]);

    res.json({
      success: true,
      timestamp: '2025-01-31 10:39:13',
      user: 'arbiferchi',
      stats: {
        contracts: contractCount,
        items: itemCount
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: '2025-01-31 10:39:13',
      user: 'arbiferchi'
    });
  }
});


router.post('/items/update-payout-rates', async (req, res) => {
  try {
    const items = await AffiliateItem.find();
    let updatedCount = 0;

    for (const item of items) {
      const contract = await AffiliateContract.findOne({
        campaignId: item.campaignId,
        'terms.eventPayouts': { 
          $elemMatch: { 
            eventCategory: 'SALE'
          }
        }
      });

      if (contract) {
        const salePayouts = contract.terms.eventPayouts
          .filter(payout => payout.eventCategory === 'SALE')
          .map(payout => ({
            eventTypeId: payout.eventTypeId,
            eventTypeName: payout.eventTypeName,
            defaultPayoutRate: payout.defaultPayoutRate,
            eventCategory: payout.eventCategory,
            payoutLevel: payout.payoutLevel
          }));

        if (salePayouts.length > 0) {
          item.payoutRates = salePayouts;
          item.lastSynced = new Date('2025-01-31 10:18:33');
          item.syncedBy = 'arbiferchi';
          await item.save();
          updatedCount++;
        }
      }
    }

    res.json({
      success: true,
      message: `Updated payout rates for ${updatedCount} items`,
      timestamp: '2025-01-31 10:18:33',
      user: 'arbiferchi'
    });
  } catch (error) {
    console.error('Failed to update payout rates:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: '2025-01-31 10:18:33',
      user: 'arbiferchi'
    });
  }
});

// Get items with their payout rates
router.get('/items/with-payout-rates', async (req, res) => {
  try {
    const items = await AffiliateItem.find().lean();

    const formattedItems = items.map(item => ({
      id: item.id,
      name: item.name,
      brand: item.brand,
      price: item.price,
      currency: item.currency,
      campaignId: item.campaignId,
      payoutRates: item.payoutRates.map(rate => ({
        eventType: rate.eventTypeName,
        rate: rate.defaultPayoutRate,
        estimatedCommission: calculateCommission(item.price, rate.defaultPayoutRate),
        category: rate.eventCategory,
        level: rate.payoutLevel
      })),
      lastSynced: item.lastSynced,
      syncedBy: item.syncedBy
    }));

    res.json({
      success: true,
      timestamp: '2025-01-31 10:18:33',
      user: 'arbiferchi',
      totalItems: formattedItems.length,
      items: formattedItems
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: '2025-01-31 10:18:33',
      user: 'arbiferchi'
    });
  }
});

// Get items by campaign
router.get('/items/campaign/:campaignId', async (req, res) => {
  try {
    const items = await AffiliateItem.find({
      campaignId: req.params.campaignId
    }).lean();

    const formattedItems = items.map(item => ({
      id: item.id,
      name: item.name,
      price: item.price,
      currency: item.currency,
      payoutRates: item.payoutRates.map(rate => ({
        eventType: rate.eventTypeName,
        rate: rate.defaultPayoutRate,
        estimatedCommission: calculateCommission(item.price, rate.defaultPayoutRate)
      }))
    }));

    res.json({
      success: true,
      timestamp: '2025-01-31 10:18:33',
      user: 'arbiferchi',
      campaignId: req.params.campaignId,
      totalItems: formattedItems.length,
      items: formattedItems
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: '2025-01-31 10:18:33',
      user: 'arbiferchi'
    });
  }
});

function calculateCommission(price, payoutRate) {
  const rate = parseFloat(payoutRate) / 100;
  return (price * rate).toFixed(2);
}

module.exports = router;