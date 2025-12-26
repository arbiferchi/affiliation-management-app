# services/product_matcher.py
import sys
import json
import pymongo
from datetime import datetime
from typing import List, Dict

def log_message(message: str, timestamp: str):
    """Write log messages to stderr to keep stdout clean for JSON"""
    print(f"[{timestamp}] {message}", file=sys.stderr)

def normalize_text(text: str) -> str:
    """Normalize text for exact matching"""
    if not text:
        return ""
    return ' '.join(''.join(char for char in text.lower() if char.isalnum() or char.isspace()).split())

class ProductMatcher:
    def __init__(self, mongo_uri: str, timestamp: str):
        self.timestamp = timestamp
        try:
            self.client = pymongo.MongoClient(mongo_uri)
            self.db = self.client.get_database()
            
            # Create text index for faster text matching
            self.db.product.create_index([("name", "text"), ("composedName", "text")])
            
            log_message(f"Connected to database: {self.db.name}", self.timestamp)
        except Exception as e:
            log_message(f"MongoDB connection error: {str(e)}", self.timestamp)
            raise

    def match_products(self, catalog_results: List[Dict]) -> List[Dict]:
        try:
            start_time = datetime.now()
            
            # Prepare catalog items
            catalog_items = []
            for result in catalog_results:
                if result.get('success') and result.get('items'):
                    for item in result['items']:
                        if item.get('name'):
                            catalog_items.append({
                                "normalizedName": normalize_text(item["name"]),
                                "originalItem": item,
                                "catalog": result["catalog"]
                            })

            log_message(f"Processing {len(catalog_items)} catalog items", self.timestamp)

            # Create a list of normalized catalog names for matching
            catalog_names = [item["normalizedName"] for item in catalog_items]

            # Prepare the aggregation pipeline
            pipeline = [
                {
                    "$project": {
                        "_id": 1,
                        "name": 1,
                        "composedName": 1,
                        "normalizedName": {
                            "$toLower": {
                                "$cond": [
                                    {"$ifNull": ["$composedName", False]},
                                    "$composedName",
                                    "$name"
                                ]
                            }
                        }
                    }
                },
                {
                    "$match": {
                        "normalizedName": {"$exists": True, "$ne": ""}
                    }
                }
            ]

            # Execute aggregation
            products = list(self.db.product.aggregate(pipeline))
            
            # Perform matching in memory (faster than doing it in MongoDB)
            matches = []
            for product in products:
                normalized_product_name = normalize_text(product.get("normalizedName", ""))
                
                for catalog_item in catalog_items:
                    catalog_name = catalog_item["normalizedName"]
                    
                    # Check for exact match first
                    if normalized_product_name == catalog_name:
                        matches.append({
                            "productId": str(product["_id"]),
                            "productName": product.get("name", ""),
                            "catalogItem": {
                                "id": catalog_item["originalItem"]["id"],
                                "name": catalog_item["originalItem"]["name"],
                                "trackingLink": catalog_item["originalItem"]["trackingLink"],
                                "price": catalog_item["originalItem"]["price"],
                                "originalPrice": catalog_item["originalItem"].get("originalPrice", 0),
                                "currency": catalog_item["originalItem"].get("currency", "USD"),
                                "brand": catalog_item["originalItem"].get("brand", ""),
                                "discountPercentage": catalog_item["originalItem"].get("discount", 0),
                                "category": catalog_item["originalItem"].get("category", "")
                            },
                            "similarity": 1.0,
                            "matchType": "exact",
                            "timestamp": self.timestamp,
                            "advertiserId": catalog_item["catalog"]["advertiserId"],
                            "advertiserName": catalog_item["catalog"]["advertiserName"],
                            "campaignId": catalog_item["catalog"]["campaignId"],
                            "campaignName": catalog_item["catalog"]["campaignName"]
                        })
                    # Check for partial match
                    

            duration = (datetime.now() - start_time).total_seconds()
            unique_products = len(set(m["productId"] for m in matches))
            
            summary = f"""
Matching Results ({self.timestamp}):
----------------------------------------
Total catalog items: {len(catalog_items)}
Total products checked: {len(products)}
Total matches found: {len(matches)}
Unique products matched: {unique_products}
Processing time: {duration:.2f} seconds
Match rate: {(len(matches) / len(catalog_items) * 100):.2f}%
"""
            log_message(summary, self.timestamp)
            
            return matches
            
        except Exception as e:
            log_message(f"Error in match_products: {str(e)}", self.timestamp)
            raise

def main():
    try:
        input_data = json.loads(sys.stdin.read())
        
        if not input_data.get("mongoUri"):
            raise ValueError("MongoDB URI is required")
            
        matcher = ProductMatcher(
            input_data["mongoUri"],
            input_data.get("timestamp", datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
        )
        matches = matcher.match_products(input_data.get("catalogResults", []))
        
        print(json.dumps({"matches": matches}))
        
    except Exception as e:
        log_message(f"Error in main: {str(e)}", datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
        print(json.dumps({"error": str(e)}))
        sys.exit(1)

if __name__ == "__main__":
    main()