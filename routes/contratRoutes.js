// routes/contractRoutes.js
const express = require('express');
const router = express.Router();
const ImpactService = require('../services/impactService');
const Contract = require('../models/affiliateContract');

// POST to fetch and sync contracts
router.post('/contracts', async (req, res) => {
  try {
    const contracts = await ImpactService.fetchContracts();
    
    res.json({
      success: true,
      message: 'Contracts synced successfully',
      timestamp: '2025-01-30 14:08:07',
      user: 'arbiferchi',
      totalSynced: contracts.length
    });
  } catch (error) {
    console.error('Contract sync failed:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: '2025-01-30 14:08:07',
      user: 'arbiferchi'
    });
  }
});

// GET all contracts
router.get('/contracts', async (req, res) => {
  try {
    const contracts = await Contract.find().lean();

    const formattedContracts = contracts.map(contract => ({
      Id: contract.contractId,
      CampaignId: contract.campaignId,
      Status: contract.status,
      StartDate: contract.startDate?.toISOString() || "",
      EndDate: contract.endDate?.toISOString() || "",
      Terms: {
        Currency: contract.terms.currency,
        EventPayouts: contract.terms.eventPayouts.map(payout => ({
          EventTypeId: payout.eventTypeId,
          EventTypeName: payout.eventTypeName,
          EventCategory: payout.eventCategory,
          DefaultPayoutRate: payout.defaultPayoutRate,
          PayoutLevel: payout.payoutLevel,
          PayoutGroups: payout.payoutGroups.map(group => ({
            Id: group.id,
            Rank: group.rank,
            PayoutRate: group.payoutRate,
            Rules: group.rules
          }))
        }))
      },
      LastSynced: contract.lastSynced?.toISOString(),
      SyncedBy: contract.syncedBy
    }));

    res.json({
      "@page": "1",
      "@total": contracts.length,
      "Contracts": formattedContracts,
      "timestamp": "2025-01-30 14:08:07",
      "user": "arbiferchi"
    });

  } catch (error) {
    console.error('Failed to fetch contracts:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: '2025-01-30 14:08:07',
      user: 'arbiferchi'
    });
  }
});

// GET payout rates for a specific contract
router.get('/contracts/:contractId/payouts', async (req, res) => {
  try {
    const contract = await Contract.findOne({ contractId: req.params.contractId }).lean();
    
    if (!contract) {
      return res.status(404).json({
        success: false,
        message: 'Contract not found',
        timestamp: '2025-01-30 14:08:07',
        user: 'arbiferchi'
      });
    }

    const payouts = contract.terms.eventPayouts.map(payout => ({
      eventType: payout.eventTypeName,
      rate: payout.defaultPayoutRate,
      category: payout.eventCategory,
      level: payout.payoutLevel
    }));

    res.json({
      success: true,
      contractId: contract.contractId,
      campaignId: contract.campaignId,
      payouts: payouts,
      timestamp: '2025-01-30 14:08:07',
      user: 'arbiferchi'
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: '2025-01-30 14:08:07',
      user: 'arbiferchi'
    });
  }
});

module.exports = router;