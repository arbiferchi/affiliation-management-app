const axios = require('axios');
const cheerio = require('cheerio');
const AffiliateItem = require('../models/affiliateItem');

class LinkValidatorService {
    async validateLink(url) {
        try {
            // Step 1: Perform a HEAD request to ensure the URL is reachable
            const headResponse = await axios.head(url, { maxRedirects: 10, timeout: 10000 });
            if (headResponse.status >= 403) {
                return { valid: false, status: `HTTP ${headResponse.status}` };
            }
    
            // Step 2: Fetch the HTML content of the page
            const htmlResponse = await axios.get(url, { maxRedirects: 5, timeout: 15000 });
            const $ = cheerio.load(htmlResponse.data);
    
            // Step 3: Extract product title from key elements
            const productTitle = $("h1.product-info__name").text().trim() ||
                                 $('h1').first().text().trim() ||
                                 $('meta[property="og:title"]').attr('content') ||
                                 $('title').text().trim();
            
            if (!productTitle) {
                return { valid: false, status: 'Product Title Not Found' };
            }
    
            // Step 4: Analyze for out-of-stock keywords
            const pageText = $('body').text().toLowerCase();
            const isOutOfStock =
                pageText.includes('out of stock') ||
                pageText.includes('unavailable') ||
                pageText.includes('sold out') ||
                pageText.includes('not available');
    
            if (isOutOfStock) {
                return { valid: false, status: 'Out of Stock' };
            }
    
            // If no issues, return valid with product title
            return { valid: true, status: `Product Available: ${productTitle}` };
        } catch (error) {
            // Handle specific errors with more accurate messages
            if (error.code === 'ECONNABORTED') {
                return { valid: false, status: 'Request Timeout' };
            }
            if (error.message.includes('maximum number of redirects exceeded')) {
                return { valid: false, status: 'Too Many Redirects' };
            }
            if (error.response && error.response.status >= 400) {
                return { valid: false, status: `HTTP ${error.response.status}` };
            }
            return { valid: false, status: `Request Failed: ${error.message}` };
        }
    }
    
    async validateAffiliateItemLinks() {
        const items = await AffiliateItem.find(); // Fetch affiliate items
        const problematicLinks = [];
        let brokenLinksCount = 0;
    
        for (const item of items) {
            const validationResult = await this.validateLink(item.url);
    
            if (!validationResult.valid) {
                brokenLinksCount++;
                problematicLinks.push({
                    url: item.url,
                    validationStatus: validationResult.status,
                });
            }
    
            item.validationStatus = validationResult.valid ? 'Valid' : 'Invalid';
            item.validationMessage = validationResult.status;
    
            if (validationResult.status.includes('Out of Stock')) {
                item.stockStatus = 'Out of Stock';
            } else if (validationResult.status.includes('Timeout')) {
                item.stockStatus = 'Timeout';
            } else if (validationResult.status.includes('Too Many Redirects')) {
                item.stockStatus = 'Redirect Error';
            } else if (validationResult.valid) {
                item.stockStatus = 'In Stock';
            } else {
                item.stockStatus = 'Unknown Error';
            }
    
            await item.save();
        }
    
        return { problematicLinks, brokenLinksCount };
    }
}

module.exports = new LinkValidatorService();