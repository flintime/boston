import { checkPineconeConnection } from '../app/lib/pinecone';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

async function testPineconeConnection() {
  try {
    console.log('Testing Pinecone connection...');
    const isConnected = await checkPineconeConnection();
    
    if (isConnected) {
      console.log('Successfully connected to Pinecone!');
    } else {
      console.error('Failed to connect to Pinecone');
      process.exit(1);
    }
  } catch (error) {
    console.error('Error testing Pinecone connection:', error);
    process.exit(1);
  }
}

// Run the test
testPineconeConnection(); 