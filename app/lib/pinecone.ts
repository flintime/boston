import { Pinecone, PineconeRecord } from '@pinecone-database/pinecone';
import { config } from 'dotenv';

// Define interfaces for the Index methods we use
interface PineconeIndex {
  query: (params: any) => Promise<{ matches: any[] }>;
  upsert: (params: any) => Promise<{ upsertedCount: number }>;
  deleteMany: (params: any) => Promise<{ deletedCount: number }>;
  describeIndexStats: () => Promise<any>;
}

// Try to load environment variables if not already loaded
try {
  config();
} catch (e) {
  console.warn('Warning: Could not load .env file', e);
}

// Log current state of environment variables
console.log('Pinecone initialization:');
console.log('- PINECONE_API_KEY:', process.env.PINECONE_API_KEY ? 'Set' : 'Not set');
console.log('- PINECONE_INDEX:', process.env.PINECONE_INDEX ? 'Set' : 'Not set');

// Set default values or use environment variables
const apiKey = process.env.PINECONE_API_KEY || '';
const indexName = process.env.PINECONE_INDEX || 'flintime';

let pinecone: Pinecone;
let index: PineconeIndex;

try {
  // Initialize the Pinecone client with the base configuration
  pinecone = new Pinecone({
    apiKey: apiKey
  });

  // Get the index instance
  index = pinecone.index(indexName) as unknown as PineconeIndex;
  
  console.log('Pinecone client initialized successfully');
} catch (error) {
  console.error('Error initializing Pinecone:', error);
  // Create fallback objects that log errors when methods are called
  pinecone = {} as Pinecone;
  
  index = {
    query: async () => {
      console.error('Pinecone index not initialized properly');
      return { matches: [] };
    },
    upsert: async () => {
      console.error('Pinecone index not initialized properly');
      return { upsertedCount: 0 };
    },
    deleteMany: async () => {
      console.error('Pinecone index not initialized properly');
      return { deletedCount: 0 };
    },
    describeIndexStats: async () => {
      console.error('Pinecone index not initialized properly');
      return {};
    }
  };
}

export { pinecone, index };

// Function to check if Pinecone connection is working
export async function checkPineconeConnection() {
  try {
    // List indexes to verify connection works
    const indexStats = await index.describeIndexStats();
    console.log('Pinecone connection successful');
    return true;
  } catch (error) {
    console.error('Pinecone connection failed:', error);
    return false;
  }
} 