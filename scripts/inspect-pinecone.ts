/**
 * This script inspects the contents of the Pinecone index to check if
 * feed AI and profile page embeddings are being stored correctly.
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
import OpenAI from 'openai';

// Define RAG namespace
const RAG_NAMESPACE = 'feed-ai-rag';

// Initialize Pinecone client
const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY || ''
});

// Initialize OpenAI for generating embeddings
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || ''
});

/**
 * Get an embedding for text
 */
async function getEmbedding(text: string): Promise<number[]> {
  try {
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text,
      encoding_format: "float"
    });
    return response.data[0].embedding;
  } catch (error) {
    console.error('Error getting OpenAI embedding:', error);
    return new Array(1536).fill(0); // Return zero vector as fallback
  }
}

// Define types for Pinecone records
interface PineconeMatch {
  id: string;
  score: number;
  metadata?: Record<string, any>;
}

interface PineconeQueryResponse {
  matches: PineconeMatch[];
  namespace?: string;
}

/**
 * Inspect the Pinecone index
 */
async function inspectPinecone() {
  console.log('=== Inspecting Pinecone Index ===');
  
  try {
    // Get the index
    const indexName = process.env.PINECONE_INDEX;
    if (!indexName) {
      throw new Error('PINECONE_INDEX is not defined in environment variables');
    }
    
    // Get the index
    const index = pinecone.index(indexName);
    console.log(`Connected to Pinecone index: ${indexName}`);
    
    // Check overall index stats
    const stats = await index.describeIndexStats();
    console.log('\nOverall Index Stats:');
    console.log(JSON.stringify(stats, null, 2));
    
    // Check namespaces
    console.log('\nNamespaces in index:');
    if (stats.namespaces) {
      Object.keys(stats.namespaces).forEach(namespace => {
        console.log(`- Namespace: "${namespace || 'default'}" with ${stats.namespaces![namespace].recordCount} records`);
      });
    } else {
      console.log('No namespaces found');
    }
    
    // Check for feed-ai-rag namespace
    const hasRagNamespace = stats.namespaces && RAG_NAMESPACE in stats.namespaces;
    console.log(`\nRAG Namespace "${RAG_NAMESPACE}": ${hasRagNamespace ? 'Found' : 'Not found'}`);
    if (hasRagNamespace && stats.namespaces) {
      console.log(`Records in RAG namespace: ${stats.namespaces[RAG_NAMESPACE].recordCount}`);
    }
    
    // Generate a dummy embedding for querying (required by Pinecone)
    console.log('\nGenerating embedding for sample query...');
    const sampleEmbedding = await getEmbedding("sample query");
    
    // Sample a few records from the default namespace
    console.log('\nSampling records from default namespace:');
    const defaultQuery = await index.query({
      vector: sampleEmbedding,
      topK: 5,
      includeMetadata: true
    });
    
    if (defaultQuery.matches && defaultQuery.matches.length > 0) {
      defaultQuery.matches.forEach((match, i) => {
        console.log(`\n[Record ${i+1}]`);
        console.log(`ID: ${match.id}`);
        console.log(`Score: ${match.score}`);
        console.log('Metadata:', match.metadata);
      });
    } else {
      console.log('No records found in default namespace');
    }
    
    // Sample records from RAG namespace if it exists
    if (hasRagNamespace) {
      console.log(`\nSampling records from "${RAG_NAMESPACE}" namespace using direct API:`);
      try {
        // Use the underlying REST API directly with fetch
        const apiKey = process.env.PINECONE_API_KEY;
        const host = process.env.PINECONE_HOST || `https://${indexName}.svc.aped-4627-b74a.pinecone.io`;
        
        const response = await fetch(`${host}/query`, {
          method: 'POST',
          headers: {
            'Api-Key': apiKey || '',
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify({
            vector: sampleEmbedding,
            topK: 5,
            includeMetadata: true,
            namespace: RAG_NAMESPACE
          })
        });
        
        const result = await response.json();
        
        if (response.ok && result.matches && result.matches.length > 0) {
          result.matches.forEach((match: PineconeMatch, i: number) => {
            console.log(`\n[Record ${i+1}]`);
            console.log(`ID: ${match.id}`);
            console.log(`Score: ${match.score}`);
            console.log('Metadata:', match.metadata);
            
            // Check if it's a feed AI record
            if (typeof match.id === 'string' && match.id.startsWith('rag-') || 
                (match.metadata && match.metadata.type && 
                  ['service', 'faq', 'promo', 'custom_response'].includes(String(match.metadata.type)))) {
              console.log('✅ This appears to be a Feed AI entry');
            }
            
            // Check if it's a profile page record
            if (typeof match.id === 'string' && match.id.startsWith('business-') || 
                (match.metadata && match.metadata.source === 'profile')) {
              console.log('✅ This appears to be a Profile page entry');
            }
          });
        } else {
          console.log('No records found in RAG namespace via direct API');
        }
      } catch (directApiError) {
        console.error('Error querying namespace via direct API:', directApiError);
      }
    } else {
      console.log('No RAG namespace found to sample');
    }
    
    console.log('\n=== Pinecone Inspection Completed ===');
    
  } catch (error) {
    console.error('Error inspecting Pinecone:', error);
  }
}

// Main function
async function main() {
  try {
    await inspectPinecone();
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

// Run the main function
main(); 