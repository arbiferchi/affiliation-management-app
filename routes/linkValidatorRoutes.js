// routes/linkValidatorRoutes.js
const express = require('express');
const LinkValidatorService = require('../services/linkValidatorService');

const router = express.Router();

// Route to validate a single link
router.post('/validate', async (req, res) => {
  try {
    const { url } = req.body;
    if (!url) return res.status(400).json({ error: 'URL is required' });

    const result = await LinkValidatorService.validateLink(url);
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});
router.post('/validate-all', async (req, res) => {
    try {
      const { problematicLinks, brokenLinksCount } = await LinkValidatorService.validateAffiliateItemLinks();
  
      if (problematicLinks.length > 0) {
        return res.json({
          message: 'Some affiliate items have issues',
          brokenLinksCount,
          problematicLinks,
        });
      }
  
      return res.json({ message: 'All affiliate items are valid', brokenLinksCount: 0 });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });
  

module.exports = router;
