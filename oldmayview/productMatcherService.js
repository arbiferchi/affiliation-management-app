// services/productMatcherService.js
const { spawn } = require('child_process');
const path = require('path');
const { formatDateTime, CURRENT_USER } = require('../datautilis/timeUtils');

class ProductMatcherService {
    static async matchProducts(catalogResults, user = CURRENT_USER) {
        return new Promise((resolve, reject) => {
            const timestamp = formatDateTime();

            const pythonProcess = spawn('python', [
                path.join(__dirname, 'product_matcher.py')
            ]);

            let outputData = '';
            let errorData = '';

            pythonProcess.stdin.write(JSON.stringify({
                mongoUri: process.env.MONGODB_URI,
                catalogResults: catalogResults,
                timestamp: timestamp,
                user: user
            }));
            pythonProcess.stdin.end();

            pythonProcess.stdout.on('data', (data) => {
                outputData += data.toString();
            });

            pythonProcess.stderr.on('data', (data) => {
                console.log(`[${timestamp}] ${data.toString()}`);
            });

            pythonProcess.on('close', (code) => {
                if (code !== 0) {
                    console.error(`[${timestamp}] Python script failed with code:`, code);
                    reject(new Error(`Python script failed with code ${code}`));
                    return;
                }

                try {
                    const result = JSON.parse(outputData);
                    if (result.error) {
                        reject(new Error(result.error));
                    } else {
                        resolve(result.matches);
                    }
                } catch (error) {
                    console.error(`[${timestamp}] Error parsing Python output:`, error);
                    reject(error);
                }
            });
        });
    }
}

module.exports = ProductMatcherService;