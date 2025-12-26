const Product = require('../models/product');
const AffiliateItem = require('../models/affiliateItem');
const AffiliateLink = require('../models/affiliateLink');
const stringSimilarity = require('string-similarity');

class MatchingService {
  static cleanText(text) {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  static sliceAffiliateName(name) {
    const words = this.cleanText(name).split(' ');
    return words.slice(0, 4).join(' '); // Take the first 3 words
  }

  static calculateMatchScore(productComposedName, affiliateSlicedName) {
    return stringSimilarity.compareTwoStrings(productComposedName, affiliateSlicedName);
  }

  static async matchProducts() {
    try {
      const currentDate = new Date('2025-01-30 10:38:47');
      const currentUser = 'arbiferchi';

      const results = await Product.aggregate([
        {
          $lookup: {
            from: 'affiliateitems',
            let: { composedNameLower: '$composedNameLower' },
            pipeline: [
              {
                $match: {
                  name: { 
                    $not: /tempered glass|screen protector|case|cover|skin|charger|cable|adapter|protective|for|compatible|holder|stand|mount|charging pad|power bank|bluetooth|wireless|protector|set|kit|bundle|pack|accessory/i
                  }
                }
              },
              {
                $addFields: {
                  slicedAffiliateName: {
                    $reduce: {
                      input: { $split: ['$name', ' '] },
                      initialValue: '',
                      in: {
                        $cond: [
                          { $lt: [{ $strLenCP: '$$value' }, 30] },
                          { $concat: ['$$value', ' ', '$$this'] },
                          '$$value'
                        ]
                      }
                    }
                  }
                }
              },
              {
                $match: {
                  $expr: {
                    $regexMatch: {
                      input: { $toLower: '$slicedAffiliateName' },
                      regex: { $toLower: '$$composedNameLower' }
                    }
                  }
                }
              },
              {
                $project: {
                  _id: 1,
                  name: 1,
                  url: 1,
                  price: 1,
                  currency: 1,
                  slicedAffiliateName: 1
                }
              }
            ],
            as: 'potentialMatches'
          }
        },
        {
          $match: { 'potentialMatches.0': { $exists: true } }
        }
      ]);

      const processedResults = [];

      for (const product of results) {
        const matches = product.potentialMatches
          .map(match => ({
            ...match,
            score: this.calculateMatchScore(
              product.composedNameLower,
              this.cleanText(match.slicedAffiliateName)
            )
          }))
          .filter(match => match.score >= 0.62) // Lower threshold for more matches
          .sort((a, b) => b.score - a.score)
          .map(match => ({
            impactItemId: match._id,
            score: match.score,
            affiliateLink: match.url,
            price: {
              amount: match.price,
              currency: match.currency
            },
            matchType: match.score > 0.95 ? 'exact' : 'fuzzy',
            debug: {
              productComposedName: product.composedNameLower,
              affiliateSlicedName: match.slicedAffiliateName,
              similarity: match.score
            }
          }));

        if (matches.length > 0) {
          processedResults.push({
            productId: product._id,
            matches
          });
        }
      }

      // Store results in AffiliateLink collection
      const bulkOps = processedResults.map(result => ({
        updateOne: {
          filter: { productId: result.productId },
          update: {
            $set: {
              productId: result.productId,
              affiliateLinks: result.matches.map(match => ({
                advertiserId: 'default',
                advertiserName: 'default',
                campaignId: 'default',
                affiliateLink: match.affiliateLink,
                price: match.price,
                matchQuality: match.score,
                matchType: match.matchType,
                catalogItemId: match.impactItemId,
                updatedAt: currentDate,
                timestamp: currentDate.toISOString(),
                user: currentUser
              }))
            }
          },
          upsert: true
        }
      }));

      if (bulkOps.length > 0) {
        await AffiliateLink.bulkWrite(bulkOps);
      }

      console.log(`Successfully matched ${processedResults.length} products`);
      return processedResults;

    } catch (error) {
      console.error('Matching failed:', error);
      throw error;
    }
  }
}

module.exports = MatchingService;