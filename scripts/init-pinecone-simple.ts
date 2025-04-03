/**
 * This script initializes Pinecone for RAG without requiring model imports.
 */

// Important: Load dotenv before any other imports
import * as dotenv from 'dotenv';
// Load environment variables from .env file
dotenv.config({ path: '.env' });

// Log environment variables (without revealing sensitive data)
console.log('Environment variables loaded:');
console.log('PINECONE_API_KEY:', process.env.PINECONE_API_KEY ? '[Set]' : '[Not Set]');
console.log('PINECONE_INDEX:', process.env.PINECONE_INDEX);
console.log('USE_PINECONE_RAG:', process.env.USE_PINECONE_RAG);

// Only continue with Pinecone imports if API key is set
if (!process.env.PINECONE_API_KEY) {
  console.error('ERROR: PINECONE_API_KEY is not defined in environment variables');
  process.exit(1);
}

// Import Pinecone SDK
import { Pinecone } from '@pinecone-database/pinecone';

// Initialize Pinecone client
const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY || ''
});

// Define a namespace for RAG data to keep it separate from search data
const RAG_NAMESPACE = 'feed-ai-rag';

/**
 * Initialize Pinecone for RAG
 */
async function initPinecone() {
  console.log('=== Initializing Pinecone for RAG ===');
  
  try {
    // Get the index
    const indexName = process.env.PINECONE_INDEX;
    if (!indexName) {
      throw new Error('PINECONE_INDEX is not defined in environment variables');
    }
    
    // List indexes to verify connection
    const indexes = await pinecone.listIndexes();
    console.log('Available Pinecone indexes:', indexes);
    
    // Get the specific index
    const index = pinecone.index(indexName);
    console.log(`Successfully connected to Pinecone index: ${indexName}`);
    
    // Check index stats
    const stats = await index.describeIndexStats();
    console.log('Pinecone index stats:', stats);
    
    console.log('=== Pinecone initialization completed ===');
    console.log('');
    console.log('To index business data into Pinecone, use the following steps:');
    console.log('1. Make sure your .env file includes USE_PINECONE_RAG=true');
    console.log('2. Restart your application with: npm run dev');
    console.log('3. Business data will be automatically indexed when accessed through the Feed AI or Chat API');
    
  } catch (error) {
    console.error('Error initializing Pinecone:', error);
  }
}

/**
 * Main function
 */
async function main() {
  try {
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