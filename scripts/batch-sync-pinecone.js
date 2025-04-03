require('dotenv').config();
const { MongoClient } = require('mongodb');
const { Pinecone } = require('@pinecone-database/pinecone');
const OpenAI = require('openai');

// Initialize clients
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY
});

async function batchSyncToPinecone() {
  const mongoClient = new MongoClient(process.env.MONGODB_URI);
  const pineconeIndex = pinecone.index(process.env.PINECONE_INDEX);
  
  try {
    console.log('Starting batch sync...');
    await mongoClient.connect();
    const db = mongoClient.db();
    const businessCollection = db.collection('businesses');

    // Get last sync timestamp from Pinecone metadata or use a default date
    const stats = await pineconeIndex.describeIndexStats();
    const lastSyncTime = new Date(stats.databaseMetadata?.lastSync || 0);
    
    // Find businesses modified since last sync
    const updatedBusinesses = await businessCollection
      .find({
        $or: [
          { updatedAt: { $gt: lastSyncTime } },
          { createdAt: { $gt: lastSyncTime } }
        ]
      })
      .toArray();

    console.log(`Found ${updatedBusinesses.length} businesses to sync`);

    if (updatedBusinesses.length === 0) {
      console.log('No businesses need syncing');
      return;
    }

    // Process businesses in batches
    const batchSize = 10;
    for (let i = 0; i < updatedBusinesses.length; i += batchSize) {
      const batch = updatedBusinesses.slice(i, i + batchSize);
      console.log(`Processing batch ${Math.floor(i/batchSize) + 1}/${Math.ceil(updatedBusinesses.length/batchSize)}`);

      const vectors = await Promise.all(batch.map(async (business) => {
        const businessText = `
          Business Name: ${business.business_name}
          Category: ${business.Business_Category}
          Description: ${business.description}
          Subcategories: ${business.Business_Subcategories?.join(', ')}
          Features: ${business.business_features?.join(', ')}
          Address: ${business.address}, ${business.city}, ${business.state} ${business.zip_code}
        `.trim();

        const embedding = await openai.embeddings.create({
          model: "text-embedding-3-small",
          input: businessText.slice(0, 8191), // Ensure we stay within the token limit
          encoding_format: "float"
        });

        return {
          id: business._id.toString(),
          values: embedding.data[0].embedding,
          metadata: {
            name: business.business_name,
            category: business.Business_Category,
            description: business.description,
            subcategories: business.Business_Subcategories || [],
            features: business.business_features || [],
            latitude: business.latitude?.toString() || '0',
            longitude: business.longitude?.toString() || '0',
            address: business.address,
            city: business.city,
            state: business.state,
            zip_code: business.zip_code
          }
        };
      }));

      // Upsert vectors to Pinecone
      await pineconeIndex.upsert(vectors);
      console.log(`Uploaded ${vectors.length} vectors to Pinecone`);
    }

    // Update last sync timestamp in Pinecone metadata
    await pineconeIndex.configureIndex({
      metadata: {
        lastSync: new Date().toISOString()
      }
    });

    console.log('Batch sync completed successfully!');
    
  } catch (error) {
    console.error('Error during batch sync:', error);
    process.exit(1);
  } finally {
    await mongoClient.close();
  }
}

// Run the batch sync
batchSyncToPinecone(); 