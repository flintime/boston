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

async function generateEmbedding(text) {
  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: text.slice(0, 8191), // Ensure we stay within the token limit
    encoding_format: "float"
  });
  return response.data[0].embedding;
}

async function syncMongoDBToPinecone() {
  const mongoClient = new MongoClient(process.env.MONGODB_URI);
  const pineconeIndex = pinecone.index(process.env.PINECONE_INDEX);
  
  try {
    console.log('Connecting to MongoDB...');
    await mongoClient.connect();
    const db = mongoClient.db();
    const businessCollection = db.collection('businesses');

    console.log('Fetching businesses from MongoDB...');
    const businesses = await businessCollection.find({}).toArray();
    console.log(`Found ${businesses.length} businesses`);

    // Process businesses in batches
    const batchSize = 10;
    for (let i = 0; i < businesses.length; i += batchSize) {
      const batch = businesses.slice(i, i + batchSize);
      console.log(`Processing batch ${Math.floor(i/batchSize) + 1}/${Math.ceil(businesses.length/batchSize)}`);

      const vectors = await Promise.all(batch.map(async (business) => {
        // Create rich text representation of the business
        const businessText = `
          Business Name: ${business.business_name}
          Category: ${business.Business_Category}
          Description: ${business.description}
          Subcategories: ${business.Business_Subcategories?.join(', ')}
          Features: ${business.business_features?.join(', ')}
          Address: ${business.address}, ${business.city}, ${business.state} ${business.zip_code}
        `.trim();

        // Generate embedding
        const embedding = await generateEmbedding(businessText);

        // Convert coordinates to strings for metadata
        const latitude = business.latitude?.toString() || '0';
        const longitude = business.longitude?.toString() || '0';

        return {
          id: business._id.toString(),
          values: embedding,
          metadata: {
            name: business.business_name,
            category: business.Business_Category,
            description: business.description,
            subcategories: business.Business_Subcategories || [],
            features: business.business_features || [],
            latitude,
            longitude,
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

    console.log('Sync completed successfully!');
    
    // Verify the sync
    const stats = await pineconeIndex.describeIndexStats();
    console.log('Pinecone index stats:', stats);

  } catch (error) {
    console.error('Error during sync:', error);
    process.exit(1);
  } finally {
    await mongoClient.close();
  }
}

// Run the sync
syncMongoDBToPinecone(); 