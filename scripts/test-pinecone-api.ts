/**
 * Test script for Pinecone API module
 * This script tests direct Pinecone integration
 */

// Import dotenv before other imports and load from project root
import path from 'path';
import { config } from 'dotenv';
import fs from 'fs';
import { Pinecone } from '@pinecone-database/pinecone';

// Load environment variables from all possible locations
config({ path: path.resolve(process.cwd(), '.env') });
config({ path: path.resolve(process.cwd(), '.env.local') });

// Read the .env file directly to ensure we have the required variables
try {
  const envFile = fs.readFileSync(path.resolve(process.cwd(), '.env'), 'utf8');
  
  // Extract MONGODB_URI
  const mongoUriMatch = envFile.match(/MONGODB_URI="([^"]+)"/);
  if (mongoUriMatch && mongoUriMatch[1]) {
    process.env.MONGODB_URI = mongoUriMatch[1];
    console.log('Set MONGODB_URI from .env file');
  }
  
  // Extract PINECONE_API_KEY
  const pineconeKeyMatch = envFile.match(/PINECONE_API_KEY=([^\n]+)/);
  if (pineconeKeyMatch && pineconeKeyMatch[1]) {
    process.env.PINECONE_API_KEY = pineconeKeyMatch[1];
    console.log('Set PINECONE_API_KEY from .env file');
  }
  
  // Extract PINECONE_INDEX
  const pineconeIndexMatch = envFile.match(/PINECONE_INDEX=([^\n]+)/);
  if (pineconeIndexMatch && pineconeIndexMatch[1]) {
    process.env.PINECONE_INDEX = pineconeIndexMatch[1];
    console.log('Set PINECONE_INDEX from .env file');
  }
} catch (error) {
  console.error('Error reading .env file:', error);
}

console.log('Environment check:');
console.log('- PINECONE_API_KEY:', process.env.PINECONE_API_KEY ? 'Set' : 'Not set');
console.log('- PINECONE_INDEX:', process.env.PINECONE_INDEX ? 'Set' : 'Not set');
console.log('- USE_PINECONE_RAG:', process.env.USE_PINECONE_RAG);

// Test function
async function testPinecone() {
  console.log('========================================');
  console.log('Testing Pinecone Integration');
  console.log('========================================');
  
  try {
    // Initialize Pinecone client
    console.log('Initializing Pinecone client...');
    const pinecone = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY || ''
    });
    
    // Get the index
    console.log('Getting Pinecone index...');
    const index = pinecone.index(process.env.PINECONE_INDEX || 'flintime');
    
    // Create a test vector
    const testVector = {
      id: `test-vector-${Date.now()}`,
      values: new Array(1536).fill(0).map(() => Math.random()), // Random vector
      metadata: {
        test: true,
        timestamp: new Date().toISOString()
      }
    };
    
    // Upsert the test vector
    console.log('Upserting test vector to Pinecone...');
    const upsertResult = await index.upsert([testVector]);
    
    console.log('Upsert result:', upsertResult);
    
    // Query the test vector
    console.log('Querying Pinecone...');
    const queryResult = await index.query({
      vector: testVector.values,
      topK: 1,
      includeMetadata: true
    });
    
    console.log('Query result:', queryResult);
    
    // Delete the test vector
    console.log('Deleting test vector...');
    const deleteResult = await index.deleteOne(testVector.id);
    
    console.log('Delete result:', deleteResult);
    
    console.log('========================================');
    console.log('All tests passed!');
    console.log('========================================');
  } catch (error) {
    console.error('Error during tests:', error);
  }
}

// Run the test
testPinecone(); 