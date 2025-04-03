#!/usr/bin/env ts-node

import dotenv from 'dotenv';
import path from 'path';
import { initializeAllBusinessVectorStores } from '../app/lib/rag-pinecone';
import { checkPineconeConnection } from '../app/lib/pinecone';

// Load environment variables properly
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

// Verify that essential environment variables are present
if (!process.env.OPENAI_API_KEY) {
  console.error("ERROR: OPENAI_API_KEY is missing from environment variables!");
  console.error("Please run 'npm run rag:setup' to set up your OpenAI API key");
  process.exit(1);
}

if (!process.env.PINECONE_API_KEY || !process.env.PINECONE_INDEX) {
  console.error("ERROR: Pinecone configuration is missing from environment variables!");
  console.error("Make sure PINECONE_API_KEY and PINECONE_INDEX are set in your .env file");
  process.exit(1);
}

console.log('Starting Pinecone vector store initialization...');
console.log(`Using OpenAI API Key: ${process.env.OPENAI_API_KEY.substring(0, 5)}...${process.env.OPENAI_API_KEY.substring(process.env.OPENAI_API_KEY.length - 4)}`);
console.log(`Using Pinecone Index: ${process.env.PINECONE_INDEX}`);

async function main() {
  try {
    // First check Pinecone connection
    console.log('Checking Pinecone connection...');
    const isPineconeConnected = await checkPineconeConnection();
    if (!isPineconeConnected) {
      console.error('Failed to connect to Pinecone. Please check your API key and index name.');
      process.exit(1);
    }
    
    // Initialize vector stores
    console.log('Initializing Pinecone vector stores for all businesses...');
    await initializeAllBusinessVectorStores();
    console.log('Pinecone vector store initialization completed successfully!');
    
    // Set environment variable to use Pinecone for RAG
    console.log('\nTo enable Pinecone for RAG, add the following to your .env file:');
    console.log('USE_PINECONE_RAG=true');
    
    process.exit(0);
  } catch (error) {
    console.error('Error during Pinecone vector store initialization:', error);
    process.exit(1);
  }
}

main(); 