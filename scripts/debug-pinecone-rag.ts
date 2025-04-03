/**
 * This script debugs and fixes the Pinecone RAG implementation
 * by adding detailed logging and ensuring the namespace is properly set.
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

// Only continue with imports if API key is set
if (!process.env.PINECONE_API_KEY) {
  console.error('ERROR: PINECONE_API_KEY is not defined in environment variables');
  process.exit(1);
}

// Import needed modules
import mongoose from 'mongoose';
import { Pinecone } from '@pinecone-database/pinecone';
import OpenAI from 'openai';

// Define RAG namespace
const RAG_NAMESPACE = 'feed-ai-rag';

// Initialize OpenAI for generating embeddings
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || ''
});

// Initialize Pinecone client
const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY || ''
});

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

// Function to get embedding from OpenAI
async function getEmbedding(text: string): Promise<number[]> {
  try {
    console.log(`Getting embedding for text (length: ${text.length} chars)`);
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text,
      encoding_format: "float"
    });
    console.log(`Embedding generated successfully (dimension: ${response.data[0].embedding.length})`);
    return response.data[0].embedding;
  } catch (error) {
    console.error('Error getting OpenAI embedding:', error);
    return new Array(1536).fill(0); // Return zero vector as fallback
  }
}

// Define interfaces
interface DocumentMetadata {
  businessId: string;
  type: string;
  source: string;
  serviceId?: string;
  faqId?: string;
  promoId?: string;
  responseId?: string;
}

interface Document {
  pageContent: string;
  metadata: DocumentMetadata;
}

// Fixed function to store document in Pinecone with proper namespace
async function storeDocumentInPinecone(document: Document, embedding: number[]): Promise<boolean> {
  try {
    const id = `rag-${document.metadata.businessId}-${document.metadata.type}-${
      document.metadata.serviceId || 
      document.metadata.faqId || 
      document.metadata.promoId || 
      document.metadata.responseId || 
      Date.now()
    }`;
    
    console.log(`Storing document with ID: ${id}`);
    console.log(`Document type: ${document.metadata.type}, source: ${document.metadata.source}`);
    console.log(`Using namespace: ${RAG_NAMESPACE}`);
    
    const indexName = process.env.PINECONE_INDEX;
    if (!indexName) {
      throw new Error('PINECONE_INDEX is not defined in environment variables');
    }
    
    const index = pinecone.index(indexName);
    
    // Prepare vector record with correct format for Pinecone v4
    const vectorRecord = {
      id,
      values: embedding,
      metadata: {
        ...document.metadata,
        content: document.pageContent,
      }
    };
    
    console.log('Using direct upsert method with single vector');
    
    // Directly use upsert with the correct format
    await index.upsert([vectorRecord]);
    
    console.log(`Document stored successfully using direct method`);
    
    // Now let's try to add a duplicate with namespace to force namespace creation
    console.log(`Attempting to create namespace "${RAG_NAMESPACE}" by using internal API`);
    
    try {
      // Type assertion for extended Pinecone methods
      interface PineconeExtendedIndex {
        upsert: (records: any[], options?: any) => Promise<any>;
      }
      
      // Use the underlying REST API directly with fetch
      const apiKey = process.env.PINECONE_API_KEY;
      const host = process.env.PINECONE_HOST || `https://${indexName}.svc.aped-4627-b74a.pinecone.io`;
      
      const response = await fetch(`${host}/vectors/upsert`, {
        method: 'POST',
        headers: {
          'Api-Key': apiKey || '',
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          vectors: [vectorRecord],
          namespace: RAG_NAMESPACE
        })
      });
      
      const result = await response.json();
      console.log('Namespace creation response:', result);
      
      if (response.ok) {
        console.log(`Successfully created namespace "${RAG_NAMESPACE}"`);
        return true;
      } else {
        console.error(`Failed to create namespace: ${response.statusText}`);
        return false;
      }
    } catch (namespaceError) {
      console.error('Error attempting to create namespace:', namespaceError);
      // Even if namespace creation fails, we've still stored the document in the default namespace
      return true;
    }
  } catch (error) {
    console.error('Error storing document in Pinecone:', error);
    return false;
  }
}

// Function to test indexing with a single business
async function testIndexSingleBusiness(businessId: string) {
  console.log(`=== Testing indexing for business ${businessId} ===`);
  
  try {
    // Connect to MongoDB
    const db = await connectToMongoDB();
    
    // Fetch business data
    console.log('Fetching business data...');
    const aiFeedData = await db
      .collection('aifeeds')
      .findOne({ businessId: new mongoose.Types.ObjectId(businessId) });
    
    const businessData = await db
      .collection('businesses')
      .findOne({ _id: new mongoose.Types.ObjectId(businessId) });
    
    if (!aiFeedData) {
      console.log('No AI Feed data found for this business');
    } else {
      console.log('AI Feed data found:', {
        services: aiFeedData.services?.length || 0,
        faqs: aiFeedData.faqs?.length || 0,
        promotions: aiFeedData.promotions?.length || 0,
        customResponses: aiFeedData.customResponses?.length || 0
      });
    }
    
    if (!businessData) {
      console.log('No Business data found');
      return 0;
    } else {
      console.log('Business data found:', {
        name: businessData.business_name,
        category: businessData.Business_Category,
        subcategories: businessData.Business_Subcategories?.length || 0
      });
    }
    
    // Documents to store
    const documents: Document[] = [];
    
    // Add basic business info
    documents.push({
      pageContent: `Business Name: ${businessData.business_name}
Description: ${businessData.description || 'Not provided'}
Category: ${businessData.Business_Category || 'Not specified'}`,
      metadata: { 
        businessId, 
        type: 'basic_info',
        source: 'business_profile'
      }
    });
    
    // Add services from AI Feed if available
    if (aiFeedData?.services && aiFeedData.services.length > 0) {
      console.log(`Processing ${aiFeedData.services.length} services`);
      for (const service of aiFeedData.services) {
        documents.push({
          pageContent: `Service: ${service.name}
Description: ${service.description || 'No description'}
Price: ${service.price ? '$' + service.price : 'Not specified'}
Duration: ${service.duration ? service.duration + ' minutes' : 'Not specified'}`,
          metadata: { 
            businessId, 
            type: 'service',
            serviceId: service._id?.toString() || `service-${Date.now()}`,
            source: 'feed_ai'
          }
        });
      }
    }
    
    // Process each document
    console.log(`Processing ${documents.length} documents for embedding and storage`);
    let successCount = 0;
    
    for (const document of documents) {
      // Get embedding for document
      const embedding = await getEmbedding(document.pageContent);
      
      // Store in Pinecone
      const success = await storeDocumentInPinecone(document, embedding);
      if (success) successCount++;
    }
    
    console.log(`=== Processing completed: ${successCount}/${documents.length} documents stored successfully ===`);
    return successCount;
    
  } catch (error) {
    console.error('Error in test indexing:', error);
    return 0;
  }
}

// Function to inspect Pinecone after changes
async function inspectPineconeAfterChanges() {
  console.log('\n=== Inspecting Pinecone after changes ===');
  
  try {
    const indexName = process.env.PINECONE_INDEX;
    if (!indexName) {
      throw new Error('PINECONE_INDEX is not defined in environment variables');
    }
    
    const index = pinecone.index(indexName);
    
    // Check overall index stats
    const stats = await index.describeIndexStats();
    console.log('\nOverall Index Stats:');
    console.log(JSON.stringify(stats, null, 2));
    
    // Check for feed-ai-rag namespace
    if (stats.namespaces) {
      const hasRagNamespace = RAG_NAMESPACE in stats.namespaces;
      console.log(`\nRAG Namespace "${RAG_NAMESPACE}": ${hasRagNamespace ? 'Found' : 'Not found'}`);
      
      if (hasRagNamespace) {
        console.log(`Records in RAG namespace: ${stats.namespaces[RAG_NAMESPACE].recordCount}`);
      }
    }

    // Use direct API call to query the namespace
    console.log('\nAttempting direct query of namespace using REST API...');
    try {
      // Generate a dummy embedding for querying
      const queryText = "sample query";
      console.log(`Generating embedding for query: "${queryText}"`);
      const queryEmbedding = await getEmbedding(queryText);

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
          vector: queryEmbedding,
          topK: 10,
          includeMetadata: true,
          namespace: RAG_NAMESPACE
        })
      });
      
      const result = await response.json();
      console.log('Direct query response:', JSON.stringify(result, null, 2));
      
      if (response.ok && result.matches && result.matches.length > 0) {
        console.log(`Found ${result.matches.length} records in namespace "${RAG_NAMESPACE}" via direct API call`);
        console.log('\nSample records:');
        result.matches.forEach((match: any, i: number) => {
          console.log(`\n[Record ${i+1}]`);
          console.log(`ID: ${match.id}`);
          console.log(`Score: ${match.score}`);
          console.log('Metadata:', match.metadata);
        });
      } else {
        console.log(`No records found in namespace "${RAG_NAMESPACE}" via direct API call`);
      }
    } catch (queryError) {
      console.error('Error querying namespace via direct API:', queryError);
    }
  } catch (error) {
    console.error('Error inspecting Pinecone:', error);
  }
}

// Main function
async function main() {
  try {
    // Check if business ID was provided as argument
    const businessId = process.argv[2];
    if (!businessId) {
      console.error('Please provide a business ID as an argument');
      console.log('Usage: npm run debug:rag [businessId]');
      process.exit(1);
    }
    
    // Test indexing for the specified business
    await testIndexSingleBusiness(businessId);
    
    // Inspect Pinecone after changes
    await inspectPineconeAfterChanges();
    
    console.log('\nDebug completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('Error in debug process:', error);
    process.exit(1);
  } finally {
    // Close mongoose connection
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.close();
      console.log('MongoDB connection closed');
    }
  }
}

// Run the main function
main(); 