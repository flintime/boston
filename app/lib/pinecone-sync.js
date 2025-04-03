const { Pinecone } = require('@pinecone-database/pinecone');
const OpenAI = require('openai');

// Initialize clients
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY
});

const pineconeIndex = pinecone.index(process.env.PINECONE_INDEX);

async function generateEmbedding(text) {
  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: text,
    encoding_format: "float"
  });
  return response.data[0].embedding;
}

async function createBusinessVector(business) {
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
}

// Function to sync a single business
async function syncBusinessToPinecone(business) {
  try {
    const vector = await createBusinessVector(business);
    await pineconeIndex.upsert([vector]);
    console.log(`Synced business ${business.business_name} to Pinecone`);
    return true;
  } catch (error) {
    console.error(`Error syncing business ${business.business_name} to Pinecone:`, error);
    return false;
  }
}

// Function to delete a business from Pinecone
async function deleteBusinessFromPinecone(businessId) {
  try {
    await pineconeIndex.deleteOne(businessId.toString());
    console.log(`Deleted business ${businessId} from Pinecone`);
    return true;
  } catch (error) {
    console.error(`Error deleting business ${businessId} from Pinecone:`, error);
    return false;
  }
}

// Function to update a business in Pinecone
async function updateBusinessInPinecone(business) {
  return syncBusinessToPinecone(business); // Upsert will handle the update
}

module.exports = {
  syncBusinessToPinecone,
  deleteBusinessFromPinecone,
  updateBusinessInPinecone
}; 