// services/impactService.js
require('dotenv').config();
const axios = require('axios');
const AffiliateItem = require('../models/affiliateItem');
const AffiliateContract = require('../models/affiliateContract');

class ImpactService {
  constructor() {
    if (!process.env.IMPACT_ACCOUNT_SID || !process.env.IMPACT_AUTH_TOKEN) {
      throw new Error('Impact API credentials not configured in environment variables');
    }

    this.config = {
      baseURL: 'https://api.impact.com/Mediapartners',
      accountSid: process.env.IMPACT_ACCOUNT_SID,
      authToken: process.env.IMPACT_AUTH_TOKEN,
      timeout: 30000,
      maxRetries: 3,
      currentDate: new Date('2025-01-29 21:02:40'),
      currentUser: 'arbiferchi'
    };
  }

  getAuthHeaders() {
    return {
      'Authorization': `Basic ${Buffer.from(`${this.config.accountSid}:${this.config.authToken}`).toString('base64')}`,
      'Content-Type': 'application/json'
    };
  }

  async fetchWithRetry(url, options = {}, retries = this.config.maxRetries) {
    try {
      const response = await axios({
        url,
        method: 'GET',
        headers: this.getAuthHeaders(),
        timeout: this.config.timeout,
        ...options
      });
      return response.data;
    } catch (error) {
      if (retries > 0 && error.response?.status >= 500) {
        console.log(`Retrying ${url} (${retries} retries left)`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        return this.fetchWithRetry(url, options, retries - 1);
      }
      throw error;
    }
  }

  async fetchCatalogs() {
    try {
      const data = await this.fetchWithRetry(
        `${this.config.baseURL}/${this.config.accountSid}/Catalogs`
      );

      const catalogs = Array.isArray(data) ? data : data?.Catalogs || [];
      return catalogs
        .filter(catalog => catalog?.Id && catalog?.Name)
        .map(catalog => ({
          id: catalog.Id,
          name: catalog.Name,
          campaignId: catalog.CampaignId,
          advertiserId: catalog.AdvertiserId,
          itemsCount: parseInt(catalog.NumberOfItems, 10) || 0,
          currency: catalog.Currency || 'USD',
          lastUpdated: new Date(catalog.DateLastUpdated)
        }));
    } catch (error) {
      console.error('Catalog fetch failed:', error.message);
      throw new Error('Failed to fetch catalogs');
    }
  }

  async fetchPaginatedItems(catalogId) {
    let items = [];
    let page = 1;
    let totalItems = 0;
    
    do {
      const data = await this.fetchWithRetry(
        `${this.config.baseURL}/${this.config.accountSid}/Catalogs/${catalogId}/Items`,
        { params: { page } }
      );

      if (data?.Items) {
        items = items.concat(data.Items);
        totalItems = data.TotalItems || 0;
        page = data.Pagination?.NextPage;
      }
    } while (page && items.length < totalItems);

    return items;
  }



async transformItem(item, catalogId) {
  try {
    console.log(`Transforming item ${item.Id} from catalog ${catalogId}`);
    
    // Find the contract for this item's campaign
    const contract = await AffiliateContract.findOne({
      campaignId: item.CampaignId,
      'terms.eventPayouts': { 
        $elemMatch: { 
          eventCategory: 'SALE'
        }
      }
    });

    console.log(`Found contract for campaign ${item.CampaignId}:`, contract ? 'yes' : 'no');

    const payoutRates = contract?.terms?.eventPayouts
      ?.filter(payout => payout.eventCategory === 'SALE')
      ?.map(payout => ({
        eventTypeId: payout.eventTypeId,
        eventTypeName: payout.eventTypeName,
        defaultPayoutRate: payout.defaultPayoutRate,
        eventCategory: payout.eventCategory,
        payoutLevel: payout.payoutLevel
      })) || [];

    console.log(`Found ${payoutRates.length} payout rates for item ${item.Id}`);

    const transformed = {
      id: item.Id,
      campaignId: item.CampaignId,
      name: item.Name,
      brand: (item.Manufacturer || '').trim().toLowerCase(),
      price: parseFloat(item.CurrentPrice) || 0,
      currency: item.Currency || 'USD',
      url: item.Url,
      image: item.ImageUrl,
      category: item.Category,
      stockStatus: item.StockAvailability,
      catalogId,
      payoutRates,
      lastSynced: new Date('2025-01-31 10:33:53'),
      syncedBy: 'arbiferchi'
    };

    return transformed;
  } catch (error) {
    console.error(`Failed to transform item ${item?.Id}:`, error);
    return null;
  }
}

// services/impactService.js

async syncCatalog(catalogId) {
  try {
    const items = await this.fetchPaginatedItems(catalogId);
    
    // Fetch all relevant contracts once
    const contracts = await AffiliateContract.find({
      'terms.eventPayouts': { 
        $elemMatch: { eventCategory: 'SALE' }
      }
    }).lean();

    // Create a map of campaign IDs to payout rates
    const campaignPayoutMap = new Map();
    contracts.forEach(contract => {
      const payoutRates = contract.terms.eventPayouts
        .filter(payout => payout.eventCategory === 'SALE')
        .map(payout => ({
          eventTypeId: payout.eventTypeId,
          eventTypeName: payout.eventTypeName,
          defaultPayoutRate: payout.defaultPayoutRate,
          eventCategory: payout.eventCategory,
          payoutLevel: payout.payoutLevel
        }));
      campaignPayoutMap.set(contract.campaignId, payoutRates);
    });

    const transformedItems = items.map(item => ({
      id: item.Id,
      campaignId: item.CampaignId,
      name: item.Name,
      brand: (item.Manufacturer || '').trim().toLowerCase(),
      price: parseFloat(item.CurrentPrice) || 0,
      currency: item.Currency || 'USD',
      url: item.Url,
      image: item.ImageUrl,
      category: item.Category,
      stockStatus: item.StockAvailability,
      catalogId,
      payoutRates: campaignPayoutMap.get(item.CampaignId) || [],
      lastSynced: new Date('2025-01-31 10:39:13'),
      syncedBy: 'arbiferchi'
    })).filter(Boolean);

    if (transformedItems.length > 0) {
      await AffiliateItem.deleteMany({ catalogId });
      await AffiliateItem.insertMany(transformedItems, { ordered: false });
    }

    return transformedItems;
  } catch (error) {
    console.error('Catalog sync failed:', error.message);
    throw error;
  }
}

async syncAll() {
  try {
    // Sync contracts first
    const contracts = await this.fetchContracts();
    
    // Fetch and sync catalogs in parallel
    const catalogs = await this.fetchCatalogs();
    const syncPromises = catalogs.map(catalog => this.syncCatalog(catalog.id));
    const results = await Promise.allSettled(syncPromises);

    const syncResults = results.map((result, index) => ({
      catalogId: catalogs[index].id,
      success: result.status === 'fulfilled',
      itemsSynced: result.status === 'fulfilled' ? result.value.length : 0,
      error: result.status === 'rejected' ? result.reason.message : null
    }));

    return {
      success: true,
      message: 'Successfully synced all data',
      timestamp: '2025-01-31 10:39:13',
      user: 'arbiferchi',
      results: {
        contractsSynced: contracts.length,
        catalogsProcessed: catalogs.length,
        catalogResults: syncResults
      }
    };
  } catch (error) {
    console.error('Full sync failed:', error.message);
    throw error;
  }
}

async fetchContracts() {
  try {
    const data = await this.fetchWithRetry(
      `${this.config.baseURL}/${this.config.accountSid}/Contracts`
    );
    
    const contracts = data?.Contracts || [];
    const transformedContracts = contracts
      .map(contract => this.transformContract(contract))
      .filter(Boolean);

    if (transformedContracts.length > 0) {
      await AffiliateContract.bulkWrite(
        transformedContracts.map(contract => ({
          updateOne: {
            filter: { contractId: contract.contractId },
            update: { $set: contract },
            upsert: true
          }
        })),
        { ordered: false }
      );
    }

    return transformedContracts;
  } catch (error) {
    console.error('Contract fetch failed:', error.message);
    throw error;
  }
}


transformContract(contract) {
  try {
    if (!contract || !contract.Id) {
      console.log('Invalid contract data received');
      return null;
    }

    const transformed = {
      contractId: contract.Id,
      campaignId: contract.CampaignId,
      status: contract.Status,
      startDate: contract.StartDate ? new Date(contract.StartDate) : null,
      endDate: contract.EndDate ? new Date(contract.EndDate) : null,
      brandSignatory: contract.BrandSignatory,
      brandSignatoryDate: contract.BrandSignatoryDate ? new Date(contract.BrandSignatoryDate) : null,
      partnerSignatory: contract.PartnerSignatory,
      partnerSignatoryDate: contract.PartnerSignatoryDate ? new Date(contract.PartnerSignatoryDate) : null,
      dateCreated: contract.DateCreated ? new Date(contract.DateCreated) : null,
      dateLastUpdated: contract.DateLastUpdated ? new Date(contract.DateLastUpdated) : null,
      terms: {
        currency: contract.Terms?.Currency || 'USD',
        eventPayouts: (contract.Terms?.EventPayouts || []).map(payout => ({
          eventTypeId: payout.EventTypeId,
          eventTypeName: payout.EventTypeName,
          eventCategory: payout.EventCategory,
          defaultPayoutRate: payout.DefaultPayoutRate,
          payoutLevel: payout.PayoutLevel,
          payoutGroups: (payout.PayoutGroups || []).map(group => ({
            id: group.Id,
            rank: group.Rank,
            rules: (group.Rules || []).map(rule => ({
              variable: rule.Variable,
              operator: rule.Operator,
              values: rule.Values || []
            })),
            payoutRate: group.PayoutRate
          })),
          locking: payout.Locking ? {
            basis: payout.Locking.Basis,
            period: payout.Locking.Period,
            monthOffset: payout.Locking.MonthOffset,
            dayOffset: payout.Locking.DayOffset
          } : null,
          payoutScheduling: payout.PayoutScheduling ? {
            basis: payout.PayoutScheduling.Basis,
            period: payout.PayoutScheduling.Period
          } : null,
          creditPolicy: payout.CreditPolicy,
          validReferrals: (payout.ValidReferrals || []).map(ref => ({
            type: ref.Type,
            window: ref.Window,
            windowUnit: ref.WindowUnit
          }))
        }))
      },
      lastSynced: new Date('2025-01-30 14:08:07'),
      syncedBy: 'arbiferchi'
    };

    return transformed;
  } catch (error) {
    console.error(`Failed to transform contract ${contract?.Id}:`, error);
    return null;
  }
}

async fetchContracts() {
  try {
    const data = await this.fetchWithRetry(
      `${this.config.baseURL}/${this.config.accountSid}/Contracts`
    );

    console.log('Retrieved contracts:', data['@total']);
    
    const contracts = data?.Contracts || [];
    const transformedContracts = contracts
      .map(contract => this.transformContract(contract))
      .filter(Boolean);

    if (transformedContracts.length > 0) {
      await this.syncContracts(transformedContracts);
    }

    return transformedContracts;
  } catch (error) {
    console.error('Contract fetch failed:', error.message);
    throw error;
  }
}
async syncContracts(contracts) {
  try {
    // Debug: Log contracts before saving
    console.log(`Preparing to sync ${contracts.length} contracts`);
    console.log('Sample contract data:', JSON.stringify(contracts[0], null, 2));

    const bulkOps = contracts.map(contract => ({
      updateOne: {
        filter: { contractId: contract.contractId },
        update: { $set: contract },
        upsert: true
      }
    }));

    if (bulkOps.length > 0) {
      const result = await AffiliateContract.bulkWrite(bulkOps);
      console.log('Sync result:', result);
      console.log(`Successfully synced ${bulkOps.length} contracts`);
    }
    return bulkOps.length;
  } catch (error) {
    console.error('Contract sync failed:', error.message);
    throw error;
  }
}

  
}

module.exports = new ImpactService();