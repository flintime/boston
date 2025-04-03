import { Pinecone } from '@pinecone-database/pinecone';
import { OpenAI } from 'openai';
import dotenv from 'dotenv';
import { indexBusinessDataToPinecone, deleteBusinessDataFromPinecone } from './rag-pinecone';

// Load environment variables
dotenv.config();

// Initialize clients with error handling
let openai: OpenAI | null = null;
let pinecone: Pinecone | null = null;
let pineconeIndex: any = null;

try {
  if (!process.env.OPENAI_API_KEY) {
    console.error('Warning: OPENAI_API_KEY is not configured');
  } else {
    openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }

  if (!process.env.PINECONE_API_KEY || !process.env.PINECONE_INDEX) {
    console.error('Warning: Pinecone configuration is incomplete');
  } else {
    pinecone = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY || ''
    });
    pineconeIndex = pinecone.index(process.env.PINECONE_INDEX || '');
  }
} catch (error) {
  console.error('Error initializing AI services:', error);
}

async function generateEmbedding(text: string) {
  if (!openai) {
    console.error('OpenAI client not initialized');
    return new Array(1536).fill(0); // Return zero vector as fallback
  }

  try {
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text,
      encoding_format: "float"
    });
    return response.data[0].embedding;
  } catch (error) {
    console.error('Error generating embedding:', error);
    return new Array(1536).fill(0); // Return zero vector as fallback
  }
}

async function createBusinessVector(business: any) {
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

/**
 * Sync business data to Pinecone
 * This should be called whenever business profile or Feed AI data is updated
 * 
 * @param businessId The ID of the business to sync
 * @returns Promise<boolean> Whether the sync was successful
 */
export async function syncBusinessToPinecone(businessId: string): Promise<boolean> {
  try {
    console.log(`Syncing business ${businessId} to Pinecone...`);
    
    // Check if USE_PINECONE_RAG is enabled
    if (process.env.USE_PINECONE_RAG !== 'true') {
      console.log('Pinecone RAG is disabled. Skipping sync.');
      return false;
    }
    
    // First delete any existing data for this business
    await deleteBusinessDataFromPinecone(businessId);
    
    // Then index the business data
    const count = await indexBusinessDataToPinecone(businessId);
    
    console.log(`Successfully synced business ${businessId} to Pinecone with ${count} documents`);
    return true;
  } catch (error) {
    console.error(`Error syncing business ${businessId} to Pinecone:`, error);
    return false;
  }
}

/**
 * Remove business data from Pinecone
 * This should be called whenever a business is deleted
 * 
 * @param businessId The ID of the business to remove
 * @returns Promise<boolean> Whether the removal was successful
 */
export async function deleteBusinessFromPinecone(businessId: string): Promise<boolean> {
  try {
    console.log(`Removing business ${businessId} from Pinecone...`);
    
    // Check if USE_PINECONE_RAG is enabled
    if (process.env.USE_PINECONE_RAG !== 'true') {
      console.log('Pinecone RAG is disabled. Skipping deletion.');
      return false;
    }
    
    // Delete the business data
    const success = await deleteBusinessDataFromPinecone(businessId);
    
    if (success) {
      console.log(`Successfully removed business ${businessId} from Pinecone`);
    } else {
      console.log(`Failed to remove business ${businessId} from Pinecone`);
    }
    
    return success;
  } catch (error) {
    console.error(`Error removing business ${businessId} from Pinecone:`, error);
    return false;
  }
}

/**
 * Update business data in Pinecone
 * This is just a convenience wrapper around syncBusinessToPinecone
 * 
 * @param businessId The ID of the business to update
 * @returns Promise<boolean> Whether the update was successful
 */
export async function updateBusinessInPinecone(businessId: string): Promise<boolean> {
  return syncBusinessToPinecone(businessId);
}

/**
 * Synchronizes ALL businesses in the database with Pinecone
 * This is meant to be run periodically as a scheduled task
 * 
 * @returns {Promise<{total: number, success: number, failed: number}>} Sync results
 */
export async function syncAllBusinessesToPinecone(): Promise<{total: number, success: number, failed: number}> {
  console.log('Starting full sync of all businesses to Pinecone...');
  
  try {
    // Ensure MongoDB connection
    const mongoose = await import('mongoose');
    if (mongoose.default.connection.readyState !== 1) {
      const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/flintimeai';
      await mongoose.default.connect(MONGODB_URI);
      console.log('Connected to MongoDB for full sync');
    }
    
    // Import models - needs to be imported after connection is established
    const { Business } = await import('../../models/Business');
    
    // Get all businesses
    console.log('Fetching businesses from MongoDB...');
    const businesses = await Business.find({}).lean();
    
    console.log(`Found ${businesses.length} businesses to sync with Pinecone`);
    
    // Track results
    const results = {
      total: businesses.length,
      success: 0,
      failed: 0
    };
    
    // Process each business
    for (const business of businesses) {
      // Add type assertion to handle the lean document
      const businessDoc = business as { _id: { toString(): string }, business_name?: string };
      const businessId = businessDoc._id.toString();
      try {
        console.log(`Syncing business ${businessId} (${businessDoc.business_name || 'unnamed'})...`);
        
        // Use the RAG indexing function for a comprehensive sync
        const { indexBusinessDataToPinecone } = await import('./rag-pinecone');
        const count = await indexBusinessDataToPinecone(businessId);
        
        console.log(`Successfully synced business ${businessId} with ${count} documents`);
        results.success++;
      } catch (error) {
        console.error(`Error syncing business ${businessId} to Pinecone:`, error);
        results.failed++;
      }
    }
    
    console.log(`Sync complete. Results: ${results.success} successful, ${results.failed} failed out of ${results.total} total`);
    return results;
    
  } catch (error) {
    console.error('Error during full Pinecone sync:', error);
    throw error;
  }
} 