    // src/app.js
    const express = require('express');
    const mongoose = require('mongoose');
    const connectDB = require('./config/database');
 
    const syncRoutes = require('./routes/syncRoutes');
    const matchRoutes = require('./routes/matchRoutes');
    const linkValidatorRoutes = require('./routes/linkValidatorRoutes');
    const contratRoutes = require('./routes/contratRoutes');
    require('dotenv').config();


    connectDB();



    const app = express();

    app.use(express.json());

   // app.use('/api/affiliate-links', affiliateLinksRouter);
    //app.use('/api', productroutesRouter); // Include your routes
// Routes
app.use('/api/sync', syncRoutes);

app.use('/api/match', matchRoutes);
app.use('/api/link', linkValidatorRoutes);
app.use('/api/affiliatecontract', contratRoutes);


    const PORT = process.env.PORT || 3000;

    app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);

    });