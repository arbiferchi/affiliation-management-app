// services/impactService.js
const axios = require('axios');
require('dotenv').config();

class ImpactService {
  constructor(accountSid, authToken) {
    if (!accountSid || !authToken) {
      throw new Error('Impact API credentials are required');
    }

    this.config = {
      baseURL: 'https://api.impact.com/Mediapartners',
      accountSid,
      authToken,
      timeout: 30000
    };
  }

  getAuthHeaders() {
    const auth = Buffer.from(`${this.config.accountSid}:${this.config.authToken}`).toString('base64');
    return {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json'
    };
  }

  async fetchCatalogs() {
    try {
      const url = `${this.config.baseURL}/${this.config.accountSid}/Catalogs`;
      console.log(`[${new Date().toISOString()}] Fetching catalogs from URL: ${url}`);
      
      const response = await axios.get(url, { 
        headers: this.getAuthHeaders(),
        timeout: this.config.timeout
      });

      // Extract catalogs from the response
      let catalogsData = [];
      
      if (response.data) {
        // If response.data is an array, use it directly
        if (Array.isArray(response.data)) {
          catalogsData = response.data;
        } 
        // If it's an object containing a Catalogs array
        else if (response.data.Catalogs && Array.isArray(response.data.Catalogs)) {
          catalogsData = response.data.Catalogs;
        }
        // If it's a single catalog object
        else if (response.data.Id) {
          catalogsData = [response.data];
        }
      }

      console.log(`[${new Date().toISOString()}] Found ${catalogsData.length} catalogs in response`);

      // Transform and validate each catalog
      const transformedCatalogs = catalogsData
        .filter(catalog => {
          const isValid = catalog && catalog.Id && catalog.Name;
          if (!isValid) {
            console.log(`Skipping invalid catalog:`, catalog);
          }
          return isValid;
        })
        .map(catalog => ({
          id: catalog.Id,
          name: catalog.Name,
          campaignId: catalog.CampaignId,
          campaignName: catalog.CampaignName,
          advertiserId: catalog.AdvertiserId,
          advertiserName: catalog.AdvertiserName,
          itemsUri: catalog.ItemsUri,
          numberOfItems: parseInt(catalog.NumberOfItems) || 0,
          currency: catalog.Currency || 'USD',
          language: catalog.Language,
          dateLastUpdated: catalog.DateLastUpdated
        }));

      console.log(`[${new Date().toISOString()}] Successfully transformed ${transformedCatalogs.length} catalogs`);
      return transformedCatalogs;

    } catch (error) {
      console.error('[${new Date().toISOString()}] Error fetching catalogs:', error.response?.data || error.message);
      throw error;
    }
  }

  async fetchCatalogItems(catalogId) {
    if (!catalogId) {
      throw new Error('Catalog ID is required');
    }

    try {
      const url = `${this.config.baseURL}/${this.config.accountSid}/Catalogs/${catalogId}/Items`;
      console.log(`[${new Date().toISOString()}] Fetching items for catalog ${catalogId}`);
      
      const response = await axios.get(url, { 
        headers: this.getAuthHeaders(),
        timeout: this.config.timeout
      });

      let itemsData = [];
      
      if (response.data) {
        // If response array
        if (Array.isArray(response.data)) {
          itemsData = response.data;
        }
        else if (response.data.Items && Array.isArray(response.data.Items)) {
          itemsData = response.data.Items;
        }
        // If it's a single item
        else if (response.data.Id) {
          itemsData = [response.data];
        }
      }

      console.log(`[${new Date().toISOString()}] Found ${itemsData.length} items in catalog ${catalogId}`);

      // Transform and validate items
      const transformedItems = itemsData
        .filter(item => {
          const isValid = item && item.Name && item.Id;
          if (!isValid) {
            console.log(`Skipping invalid item in catalog ${catalogId}:`, item);
          }
          return isValid;
        })
        .map(item => ({
          id: item.Id,
          name: item.Name,
          description: item.Description,
          brand: item.Manufacturer,
          trackingLink: item.Url,
          price: parseFloat(item.CurrentPrice) || 0,
          originalPrice: parseFloat(item.OriginalPrice) || 0,
          currency: item.Currency || 'USD',
          imageUrl: item.ImageUrl,
          additionalImages: item.AdditionalImageUrls || [],
          category: item.Category,
          stockStatus: item.StockAvailability,
          campaignId: item.CampaignId,
          campaignName: item.CampaignName,
          discount: parseFloat(item.DiscountPercentage) || 0,

        }));

      console.log(`[${new Date().toISOString()}] Successfully transformed ${transformedItems.length} items for catalog ${catalogId}`);
      return transformedItems;

    } catch (error) {
      console.error(`[${new Date().toISOString()}] Error fetching items for catalog ${catalogId}:`, 
        error.response?.data || error.message);
      throw error;
    }
  }

  // Helper method to process all catalogs
  async processAllCatalogs() {
    const catalogs = await this.fetchCatalogs();
    const results = [];

    console.log(`[${new Date().toISOString()}] Starting to process ${catalogs.length} catalogs`);

    for (const catalog of catalogs) {
      try {
        console.log(`[${new Date().toISOString()}] Processing catalog: ${catalog.name} (${catalog.id})`);
        const items = await this.fetchCatalogItems(catalog.id);
        results.push({
          catalog,
          items,
          success: true
        });
      } catch (error) {
        console.error(`[${new Date().toISOString()}] Error processing catalog ${catalog.name}:`, error.message);
        results.push({
          catalog,
          error: error.message,
          success: false
        });
      }
    }

    return results;
  }
}

const impactService = new ImpactService(process.env.IMPACT_ACCOUNT_SID, process.env.IMPACT_AUTH_TOKEN);
module.exports = impactService;