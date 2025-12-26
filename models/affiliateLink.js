// models/affiliateLink.js
const mongoose = require('mongoose');

const affiliateLinkSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
    index: true,
    unique: true  // Ensure productId is unique
  },
  affiliateLinks: [{
    advertiserId: {
      type: String,
      required: true
    },
    advertiserName: {
      type: String,
      required: true
    },
    campaignId: {
      type: String,
      required: true
    },
    campaignName: String,
    affiliateLink: {
      type: String,
      required: true
    },
    catalogItemId: String,
    price: {
      amount: Number,
      currency: String
    },
    discount: {
      type: Number,
      default: 0
    },
    matchQuality: Number,
    matchType: {
      type: String,
      enum: ['exact', 'fuzzy']
    },
    updatedAt: {
      type: Date,
      default: Date.now
    },
    timestamp: String,
    user: String
  }]
}, {
  timestamps: true
});

affiliateLinkSchema.index(
  { 'affiliateLinks.advertiserId': 1 },
  { 
    name: 'advertiserId_compound_index'  // Custom compound index name
  }
);

affiliateLinkSchema.index(
  { productId: 1 },
  { unique: true, name: 'unique_productId_index' }  // Add unique index on productId
);

module.exports = mongoose.model('AffiliateLink', affiliateLinkSchema);