/**
 * This script initializes Pinecone vectors for the RAG system.
 * It will create a namespace in Pinecone for the RAG data.
 * 
 * Usage: npm run rag:pinecone:init
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';
import BusinessModel from '../app/models/business.model';
import { index as pineconeIndex } from '../app/lib/pinecone';
import { 
  deleteBusinessDataFromPinecone, 
  indexBusinessDataToPinecone 
} from '../app/lib/rag-pinecone';

// Load environment variables
dotenv.config();

// Define a namespace for RAG data to keep it separate from search data
const RAG_NAMESPACE = 'feed-ai-rag';

// Type assertion for Pinecone methods with namespaces
interface PineconeExtendedIndex {
  describeIndexStats: (options?: any) => Promise<any>;
}

// Cast the index to our extended type
const extendedPineconeIndex = pineconeIndex as unknown as PineconeExtendedIndex;

/**
 * Connect to the database
 */
async function connectToDB() {
  if (mongoose.connection.readyState === 1) {
    console.log('Already connected to MongoDB');
    return;
  }

  const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/flintimeai';
  
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');
  } catch (error) {
    console.error('Error connecting to MongoDB:', error);
    process.exit(1);
  }
}

/**
 * Initialize Pinecone for RAG
 */
async function initPinecone() {
  console.log('=== Initializing Pinecone for RAG ===');
  
  try {
    // Check Pinecone status
    const stats = await extendedPineconeIndex.describeIndexStats({
      namespace: RAG_NAMESPACE
    });
    console.log('Pinecone index stats:', stats);
    
    // Get all businesses
    const businesses = await BusinessModel.find({});
    console.log(`Found ${businesses.length} businesses to process`);
    
    // Process each business
    for (const business of businesses) {
      console.log(`Processing business: ${business.business_name} (${business._id})`);
      
      // First clear any existing data for this business
      await deleteBusinessDataFromPinecone(business._id.toString());
      
      // Index business data
      const result = await indexBusinessDataToPinecone(business._id.toString());
      
      if (result > 0) {
        console.log(`Successfully indexed business: ${business.business_name} with ${result} chunks`);
      } else {
        console.error(`Failed to index business: ${business.business_name}`);
      }
    }
    
    console.log('=== Pinecone initialization completed ===');
  } catch (error) {
    console.error('Error initializing Pinecone:', error);
  }
}

/**
 * Main function
 */
async function main() {
  try {
    await connectToDB();
    await initPinecone();
    console.log('Done!');
    process.exit(0);
  } catch (error) {
    console.error('Error in Pinecone initialization:', error);
    process.exit(1);
  }
}

// Run the main function
main(); 