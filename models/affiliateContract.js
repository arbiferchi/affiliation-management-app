// models/affiliateContract.js
const mongoose = require('mongoose');

const affiliateContractSchema = new mongoose.Schema({
  contractId: {
    type: String,
    required: true,
    unique: true
  },
  campaignId: {
    type: String,
    required: true
  },
  status: {
    type: String,
    required: true
  },
  terms: {
    eventPayouts: [{
      eventTypeId: String,
      eventTypeName: String,
      defaultPayoutRate: String,
      eventCategory: String,
      payoutLevel: String
    }]
  },
  lastSynced: Date,
  syncedBy: String
}, {
  timestamps: true
});

module.exports = mongoose.model('AffiliateContract', affiliateContractSchema);