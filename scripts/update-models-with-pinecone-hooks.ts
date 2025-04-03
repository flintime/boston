/**
 * This script updates the mongoose models to include Pinecone synchronization hooks
 * and initializes all businesses in Pinecone.
 */

// Important: Load dotenv before any other imports
import * as dotenv from 'dotenv';
// Load environment variables from .env file
dotenv.config({ path: '.env' });

// Import needed modules
import mongoose from 'mongoose';
import path from 'path';

// Mongoose connection check
async function connectToMongoDB() {
  if (mongoose.connection.readyState === 1) {
    console.log('MongoDB already connected');
    return mongoose.connection;
  }

  const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/flintimeai';
  console.log(`Connecting to MongoDB at: ${MONGODB_URI}`);
  
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('MongoDB connected successfully');
    return mongoose.connection;
  } catch (error) {
    console.error('MongoDB connection error:', error);
    throw error;
  }
}

/**
 * Apply Pinecone hooks to models and initialize all businesses
 */
async function applyPineconeHooks() {
  try {
    // Connect to MongoDB
    const db = await connectToMongoDB();
    
    // Dynamically import the hooks
    const { addPineconeSyncHooks, addAIFeedSyncHooks } = await import('../app/models/business-hooks');
    
    // Apply hooks to business model
    console.log('Applying Pinecone synchronization hooks to Business model...');
    const Business = mongoose.model('Business');
    if (Business && Business.schema) {
      addPineconeSyncHooks(Business.schema);
      console.log('Successfully applied hooks to Business model');
    } else {
      console.error('Business model not found or schema not available');
    }
    
    // Apply hooks to AI feed model
    console.log('Applying Pinecone synchronization hooks to AI Feed model...');
    let AIFeed;
    try {
      AIFeed = mongoose.model('AIFeed');
    } catch (e) {
      // Model doesn't exist yet, create it
      const AIFeedSchema = new mongoose.Schema({
        businessId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Business' },
        services: Array,
        faqs: Array,
        promotions: Array,
        customResponses: Array
      }, { timestamps: true });
      
      AIFeed = mongoose.model('AIFeed', AIFeedSchema);
    }
    
    if (AIFeed && AIFeed.schema) {
      addAIFeedSyncHooks(AIFeed.schema);
      console.log('Successfully applied hooks to AI Feed model');
    } else {
      console.error('AI Feed model not found or schema not available');
    }
    
    // Initialize all businesses in Pinecone
    console.log('Initializing all businesses in Pinecone...');
    
    // Import the initialization function
    const { indexBusinessDataToPinecone } = await import('../app/lib/rag-pinecone');
    
    // Get all businesses
    const businesses = await db.collection('businesses').find({}).toArray();
    console.log(`Found ${businesses.length} businesses to initialize`);
    
    // Process each business
    let successCount = 0;
    for (const business of businesses) {
      const businessId = business._id.toString();
      try {
        console.log(`Initializing business ${businessId} (${business.business_name || 'unnamed'})...`);
        const count = await indexBusinessDataToPinecone(businessId);
        console.log(`Initialized business ${businessId} with ${count} documents`);
        successCount++;
      } catch (error) {
        console.error(`Error initializing business ${businessId}:`, error);
      }
    }
    
    console.log(`Successfully initialized ${successCount}/${businesses.length} businesses in Pinecone`);
    
  } catch (error) {
    console.error('Error applying Pinecone hooks:', error);
  } finally {
    // Close mongoose connection
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.close();
      console.log('MongoDB connection closed');
    }
  }
}

// Main function
async function main() {
  try {
    // Check if Pinecone RAG is enabled
    if (process.env.USE_PINECONE_RAG !== 'true') {
      console.error('Pinecone RAG is not enabled. Set USE_PINECONE_RAG=true in .env file to enable it.');
      process.exit(1);
    }
    
    // Apply hooks and initialize businesses
    await applyPineconeHooks();
    console.log('Successfully applied Pinecone hooks and initialized businesses');
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

// Run the main function
main(); 