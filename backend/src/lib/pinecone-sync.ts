import { Pinecone } from '@pinecone-database/pinecone';
import { OpenAI } from 'openai';
import { IBusiness } from '../models/business.model';

// Check if we're on the server side
const isServer = typeof window === 'undefined';

// Initialize clients with error handling
let openai: OpenAI | null = null;
let pinecone: Pinecone | null = null;
let pineconeIndex: any = null;

// Flag to determine if we should use Pinecone
const usePinecone = process.env.USE_PINECONE === 'true';

// Initialize OpenAI and Pinecone clients only on server side
const initializeClients = () => {
  if (!isServer) {
    return; // Don't initialize on client side
  }

  try {
    // Initialize OpenAI
    const openaiApiKey = process.env.OPENAI_API_KEY;
    if (!openaiApiKey) {
      if (isServer) console.warn('Warning: OPENAI_API_KEY is not configured');
    } else {
      openai = new OpenAI({
        apiKey: openaiApiKey
      });
    }

    // Only initialize Pinecone if explicitly enabled
    if (usePinecone) {
      const pineconeApiKey = process.env.PINECONE_API_KEY;
      const pineconeIndexName = process.env.PINECONE_INDEX;
      const pineconeEnvironment = process.env.PINECONE_ENVIRONMENT;

      if (!pineconeApiKey || !pineconeIndexName || !pineconeEnvironment) {
        if (isServer) {
          console.warn('Warning: Pinecone configuration is incomplete', {
            hasApiKey: !!pineconeApiKey,
            hasIndex: !!pineconeIndexName,
            hasEnvironment: !!pineconeEnvironment
          });
        }
      } else {
        pinecone = new Pinecone({
          apiKey: pineconeApiKey,
          environment: pineconeEnvironment
        });
        pineconeIndex = pinecone.index(pineconeIndexName);
      }
    } else {
      if (isServer) console.log('Pinecone is disabled. Using local vector store only.');
    }
  } catch (error) {
    if (isServer) console.error('Error initializing AI services:', error);
  }
};

// Initialize on import (server-side only)
if (isServer) {
  initializeClients();
}

async function generateEmbedding(text: string) {
  if (!isServer) {
    console.warn('generateEmbedding can only be called on the server side');
    return new Array(1536).fill(0);
  }

  if (!openai) {
    console.warn('OpenAI client not initialized');
    return new Array(1536).fill(0); // Return zero vector as fallback
  }

  try {
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text.slice(0, 8191), // Ensure we stay within the token limit
      encoding_format: "float"
    });
    return response.data[0].embedding;
  } catch (error) {
    console.error('Error generating embedding:', error);
    return new Array(1536).fill(0); // Return zero vector as fallback
  }
}

async function createBusinessVector(business: IBusiness) {
  if (!isServer) {
    console.warn('createBusinessVector can only be called on the server side');
    return null;
  }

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
export async function syncBusinessToPinecone(business: IBusiness) {
  if (!isServer) {
    console.warn('syncBusinessToPinecone can only be called on the server side');
    return false;
  }

  // Skip if Pinecone is disabled
  if (!usePinecone) {
    return true; // Return success without doing anything
  }

  if (!pineconeIndex) {
    initializeClients(); // Try to initialize if not already done
    if (!pineconeIndex) {
      console.warn('Pinecone client not initialized');
      return false;
    }
  }

  try {
    const vector = await createBusinessVector(business);
    if (!vector) return false;
    await pineconeIndex.upsert([vector]);
    console.log(`Synced business ${business.business_name} to Pinecone`);
    return true;
  } catch (error) {
    console.error(`Error syncing business ${business.business_name} to Pinecone:`, error);
    return false;
  }
}

// Function to delete a business from Pinecone
export async function deleteBusinessFromPinecone(businessId: string) {
  if (!isServer) {
    console.warn('deleteBusinessFromPinecone can only be called on the server side');
    return false;
  }

  // Skip if Pinecone is disabled
  if (!usePinecone) {
    return true; // Return success without doing anything
  }

  if (!pineconeIndex) {
    initializeClients(); // Try to initialize if not already done
    if (!pineconeIndex) {
      console.warn('Pinecone client not initialized');
      return false;
    }
  }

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
export async function updateBusinessInPinecone(business: IBusiness) {
  if (!isServer) {
    console.warn('updateBusinessInPinecone can only be called on the server side');
    return false;
  }
  
  // Skip if Pinecone is disabled
  if (!usePinecone) {
    return true; // Return success without doing anything
  }
  
  return syncBusinessToPinecone(business); // Upsert will handle the update
} 