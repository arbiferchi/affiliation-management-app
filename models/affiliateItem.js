// models/affiliateItem.js
const mongoose = require('mongoose');

const affiliateItemSchema = new mongoose.Schema({
  id: String,
  campaignId: String,
  name: String,
  brand: String,
  price: Number,
  currency: String,
  url: String,
  image: String,
  category: String,
  stockStatus: String,
  catalogId: String,
  payoutRates: [{
    eventTypeId: String,
    eventTypeName: String,
    defaultPayoutRate: String,
    eventCategory: String,
    payoutLevel: String
  }],
  lastSynced: Date,
  syncedBy: String
});

affiliateItemSchema.index(
  { normalizedName: 1 }, 
  { name: 'normalizedName_index' }
);

affiliateItemSchema.pre('save', async function(next) {
  try {
    this.normalizedName = `${this.brand} ${this.name}`.toLowerCase();
    
    // Find matching contract and get all SALE type payouts
    const Contract = mongoose.model('AffiliateContract');
    const contract = await Contract.findOne({
      campaignId: this.campaignId,
      'terms.eventPayouts': { 
        $elemMatch: { 
          eventCategory: 'SALE'
        }
      }
    });

    if (contract && contract.terms.eventPayouts.length > 0) {
      // Get all sale type payouts
      this.payoutRates = contract.terms.eventPayouts
        .filter(payout => payout.eventCategory === 'SALE')
        .map(payout => ({
          eventTypeId: payout.eventTypeId,
          eventTypeName: payout.eventTypeName,
          defaultPayoutRate: payout.defaultPayoutRate,
          eventCategory: payout.eventCategory,
          payoutLevel: payout.payoutLevel
        }));
    } else {
      this.payoutRates = [];
    }

    this.lastSynced = new Date('2025-01-31 10:18:33');
    this.syncedBy = 'arbiferchi';
    next();
  } catch (error) {
    next(error);
  }
});

module.exports = mongoose.model('AffiliateItem', affiliateItemSchema);