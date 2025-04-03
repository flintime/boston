# Pinecone Synchronization System

This document explains how to set up and maintain the Pinecone vector database for storing business data, profiles, and AI feed content.

## Overview

The Pinecone synchronization system ensures that all business data in the MongoDB database is properly indexed in Pinecone for fast semantic search and retrieval. This is important for:

- AI chat responses
- Recommending relevant business content
- Providing accurate business information to users

## Implementation Details

The system consists of several components:

1. **MongoDB Hooks**: Automatically sync business data to Pinecone when it changes
2. **Scheduled Sync**: Hourly job to ensure all businesses are properly indexed
3. **Manual Sync API**: Endpoint for triggering synchronization on demand
4. **Direct Integration**: Low-level functions for interacting with Pinecone

## Requirements

1. Pinecone account with an API key
2. MongoDB connection
3. `.env` file configured with the following variables:
   - `PINECONE_API_KEY` - Your Pinecone API key
   - `PINECONE_INDEX` - Name of your Pinecone index
   - `USE_PINECONE_RAG=true` - Enable Pinecone RAG features

## Setup Instructions

### 1. Initialize Pinecone with Existing Data

Run the synchronization script to create vectors for all existing businesses:

```bash
# Development
npx tsx scripts/sync-pinecone.ts

# Production
NODE_ENV=production node dist/scripts/sync-pinecone.js
```

### 2. Configure Scheduled Sync

Set up a cron job to run the sync script periodically:

```bash
# Install PM2 if not already installed
npm install -g pm2

# Start the scheduled task
pm2 start ecosystem.config.js

# Save the PM2 configuration
pm2 save

# Set up PM2 to start on system boot
pm2 startup
```

This will run the Pinecone synchronization hourly to ensure all business data is up-to-date in Pinecone.

### 3. Manual Sync (When Needed)

You can manually trigger a sync:

1. For all businesses:
   ```bash
   curl -X POST http://your-domain.com/api/admin/sync-pinecone
   ```

2. For a specific business:
   ```bash
   curl -X POST http://your-domain.com/api/admin/sync-pinecone \
     -H "Content-Type: application/json" \
     -d '{"businessId": "your-business-id"}'
   ```

## Troubleshooting

If businesses are not appearing in Pinecone:

1. Check that `USE_PINECONE_RAG=true` is set in your `.env` file
2. Verify Pinecone credentials are correct
3. Run the test script to verify Pinecone connectivity:
   ```bash
   npx tsx scripts/test-pinecone-api.ts
   ```
4. Check the logs for any errors:
   ```bash
   tail -f logs/pinecone-sync-out.log
   tail -f logs/pinecone-sync-error.log
   ```
5. Ensure the database hooks are properly applied
6. Check that the business data has valid content to index

## Known Limitations

1. **Serverless and Starter Indexes**: These Pinecone plans do not support deleting with metadata filtering. You may see warnings about this in the logs, but the synchronization will still work.

2. **Vector Dimensions**: The system uses 1536-dimensional vectors to match OpenAI's embedding model. If you use a different embedding model, you'll need to adjust the vector dimensions.

## Best Practices

1. Run a full sync after major database migrations
2. Schedule the sync job at times of low system usage
3. Monitor sync logs for any persistent failures
4. Test the RAG functionality after updating the system 