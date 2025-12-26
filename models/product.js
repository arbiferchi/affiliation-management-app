// models/product.js
const mongoose = require('mongoose');
const { Schema, model } = mongoose;

const productSchema = new mongoose.Schema({
  name: String,
  imgName: String,
  brand: String,
  category: String,
  sub_category: String,
  composedName: String,
  composedNameLower: String,
  tauxImpression: {
    type: Number,
    default: 0
  },
  pos_nouns: [String],
  positivePointsList: Object,
  negativePointsList: Object,
  positifPtsCount: Number,
  negatifPtsCount: Number
}, {
  timestamps: true
});

productSchema.index({ composedNameLower: 1 });

productSchema.pre('save', function(next) {
  this.composedNameLower = `${this.brand} ${this.name}`.toLowerCase();
  next();
});

module.exports = mongoose.model('Product', productSchema, 'product');