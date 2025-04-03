import { index as pineconeIndex } from './pinecone';
import { RecordMetadata } from '@pinecone-database/pinecone';
import OpenAI from 'openai';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { UNIFIED_NAMESPACE } from './pinecone-api'; // Import the unified namespace
import { vectorStore, getEmbedding as vectorStoreGetEmbedding } from './vector-store';

// Load environment variables
dotenv.config();

// Initialize OpenAI client with robust error handling
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || 
          (() => { 
            console.error("ERROR: OPENAI_API_KEY is missing from environment variables.");
            throw new Error("OPENAI_API_KEY missing");
          })()
});

// Type assertion for Pinecone methods with namespaces
interface PineconeExtendedIndex {
  query: (options: any) => Promise<any>;
  deleteMany: (options: any) => Promise<any>;
  upsert: (vectors: any) => Promise<any>;
  deleteOne: (id: string) => Promise<void>;
}

// Cast the index to our extended type
const extendedPineconeIndex = pineconeIndex as unknown as PineconeExtendedIndex;

// Use the unified namespace for all operations
// const RAG_NAMESPACE = 'feed-ai-rag'; // Removed - now using UNIFIED_NAMESPACE

// Interface for document metadata
interface DocumentMetadata {
  businessId: string;
  type: string;
  source: string;
  serviceId?: string;
  faqId?: string;
  promoId?: string;
  responseId?: string;
  score?: number;  // Add score property for search results
}

// Export Document interface for use in other files
export interface Document {
  pageContent: string;
  metadata: DocumentMetadata;
}

// Ensure database connection
async function ensureDbConnection() {
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(process.env.MONGODB_URI as string);
    console.log('Connected to MongoDB for RAG operations');
  }
  
  if (!mongoose.connection.db) {
    throw new Error('Database connection established but db property is undefined');
  }
  
  return mongoose.connection.db;
}

// Function to get an embedding from text
async function getEmbedding(text: string): Promise<number[]> {
  // Use the getEmbedding from vector-store
  return await vectorStoreGetEmbedding(text);
}

// Store document in the vector store
async function storeDocumentInPinecone(
  document: Document, 
  embedding: number[]
): Promise<boolean> {
  try {
    // Use the vector store adapter to store the document
    return await vectorStore.storeDocument(document, embedding);
  } catch (error) {
    console.error('Error storing document in vector store:', error);
    return false;
  }
}

// Parse business data and store in Pinecone
export async function indexBusinessDataToPinecone(businessId: string): Promise<number> {
  try {
    // Ensure database connection
    const db = await ensureDbConnection();
    
    // Fetch business data
    const aiFeedData = await db
      .collection('aifeeds')
      .findOne({ businessId: new mongoose.Types.ObjectId(businessId) });
    
    const businessData = await db
      .collection('businesses')
      .findOne({ _id: new mongoose.Types.ObjectId(businessId) });
    
    if (!aiFeedData || !businessData) {
      console.error(`No data found for business ${businessId}`);
      return 0;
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
    
    // Add location and contact
    if (businessData.address || businessData.phone || businessData.email) {
      documents.push({
        pageContent: `Address: ${businessData.address || 'Not provided'}
Phone: ${businessData.phone || 'Not provided'}
Email: ${businessData.email || 'Not provided'}
Website: ${businessData.website || 'Not provided'}`,
        metadata: { 
          businessId, 
          type: 'contact_info',
          source: 'business_profile'
        }
      });
    }
    
    // Add services
    if (aiFeedData.services && aiFeedData.services.length > 0) {
      aiFeedData.services.forEach((service: any, index: number) => {
        documents.push({
          pageContent: `Service: ${service.name}
Description: ${service.description}
Price: $${service.price}
Duration: ${service.duration} minutes`,
          metadata: { 
            businessId, 
            type: 'service',
            serviceId: service._id?.toString() || `service-${index}`,
            source: 'feed_ai'
          }
        });
      });
    }
    
    // Add FAQs
    if (aiFeedData.faqs && aiFeedData.faqs.length > 0) {
      aiFeedData.faqs.forEach((faq: any, index: number) => {
        documents.push({
          pageContent: `Question: ${faq.question}
Answer: ${faq.answer}`,
          metadata: { 
            businessId, 
            type: 'faq',
            faqId: faq._id?.toString() || `faq-${index}`,
            source: 'feed_ai'
          }
        });
      });
    }
    
    // Add promotions
    if (aiFeedData.promotions && aiFeedData.promotions.length > 0) {
      aiFeedData.promotions.forEach((promo: any, index: number) => {
        documents.push({
          pageContent: `Promotion: ${promo.name}
Description: ${promo.description}
Discount: ${promo.discountValue}${promo.discountType === 'percentage' ? '%' : ' dollars'}
Valid until: ${promo.validUntil}
First-time customers only: ${promo.isFirstTimeOnly ? 'Yes' : 'No'}`,
          metadata: { 
            businessId, 
            type: 'promotion',
            promoId: promo._id?.toString() || `promo-${index}`,
            source: 'feed_ai'
          }
        });
      });
    }
    
    // Add business hours
    if (aiFeedData.businessHours) {
      // Format business hours
      let formattedHours = '';
      const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
      
      daysOfWeek.forEach(day => {
        const dayHours = aiFeedData.businessHours[day];
        if (dayHours) {
          if (dayHours.isOpen) {
            formattedHours += `${day.charAt(0).toUpperCase() + day.slice(1)}: ${dayHours.open} - ${dayHours.close}\n`;
          } else {
            formattedHours += `${day.charAt(0).toUpperCase() + day.slice(1)}: Closed\n`;
          }
        }
      });
      
      documents.push({
        pageContent: `Business Hours:\n${formattedHours}`,
        metadata: { 
          businessId, 
          type: 'business_hours',
          source: 'feed_ai'
        }
      });
    }
    
    // Add payment methods
    if (aiFeedData.paymentMethods && aiFeedData.paymentMethods.length > 0) {
      const paymentInfo = aiFeedData.paymentMethods
        .filter((method: any) => method.enabled)
        .map((method: any) => `${method.type}${method.details ? `: ${method.details}` : ''}`)
        .join('\n');
      
      documents.push({
        pageContent: `Accepted Payment Methods:\n${paymentInfo}`,
        metadata: { 
          businessId, 
          type: 'payment_methods',
          source: 'feed_ai'
        }
      });
    }
    
    // Add custom responses
    if (aiFeedData.customResponses && aiFeedData.customResponses.length > 0) {
      aiFeedData.customResponses.forEach((response: any, index: number) => {
        documents.push({
          pageContent: `Trigger: ${response.trigger}
Response: ${response.response}`,
          metadata: { 
            businessId, 
            type: 'custom_response',
            responseId: response._id?.toString() || `response-${index}`,
            source: 'feed_ai'
          }
        });
      });
    }
    
    // First delete all existing documents for this business in the RAG namespace
    await deleteBusinessDataFromPinecone(businessId);
    
    // Store each document in Pinecone
    const results = await Promise.all(
      documents.map(async (doc) => {
        const embedding = await getEmbedding(doc.pageContent);
        return storeDocumentInPinecone(doc, embedding);
      })
    );
    
    // Count successful operations
    const successCount = results.filter(result => result).length;
    
    console.log(`Indexed ${successCount}/${documents.length} documents for business ${businessId} in Pinecone`);
    
    return successCount;
  } catch (error) {
    console.error(`Error indexing business data to Pinecone for business ${businessId}:`, error);
    return 0;
  }
}

// Delete business data from Pinecone
export async function deleteBusinessDataFromPinecone(businessId: string): Promise<boolean> {
  try {
    console.log(`Deleting business data for business ${businessId}`);
    
    // Use the vector store adapter to delete business data
    const result = await vectorStore.deleteBusinessData(businessId);
    
    console.log(`Deletion result for business ${businessId}: ${result ? 'Success' : 'Failed'}`);
    return result;
  } catch (error) {
    console.error(`Error deleting business data for business ${businessId}:`, error);
    return false;
  }
}

// Retrieve relevant chunks based on query
export async function retrieveRelevantChunks(
  businessId: string, 
  query: string,
  limit: number = 5
): Promise<Document[]> {
  try {
    console.log(`Retrieving chunks for business ${businessId} and query: "${query}"`);
    
    // Use the vector store adapter to retrieve relevant documents
    const documents = await vectorStore.retrieveRelevant(businessId, query, limit);
    
    if (documents.length === 0) {
      console.log(`No matches found for business ${businessId} and query "${query}"`);
      return [];
    }
    
    console.log(`Found ${documents.length} relevant documents for query "${query}"`);
    return documents;
  } catch (error) {
    console.error('Error retrieving relevant chunks:', error);
    return [];
  }
}

// Format retrieved chunks into context for OpenAI
export function formatChunksForContext(chunks: Document[]): string {
  if (chunks.length === 0) return '';
  
  // Group chunks by type for better organization
  const chunksByType: Record<string, Document[]> = {};
  
  chunks.forEach(chunk => {
    const type = chunk.metadata.type;
    if (!chunksByType[type]) {
      chunksByType[type] = [];
    }
    chunksByType[type].push(chunk);
  });
  
  // Format each section
  let formattedContext = '';
  
  // Add business info first if available
  if (chunksByType['basic_info']) {
    formattedContext += `## BUSINESS INFORMATION\n${chunksByType['basic_info'][0].pageContent}\n\n`;
  }
  
  // Add contact info
  if (chunksByType['contact_info']) {
    formattedContext += `## CONTACT INFORMATION\n${chunksByType['contact_info'][0].pageContent}\n\n`;
  }
  
  // Add services
  if (chunksByType['service']) {
    formattedContext += `## SERVICES\n${chunksByType['service'].map(doc => doc.pageContent).join('\n\n')}\n\n`;
  }
  
  // Add business hours
  if (chunksByType['business_hours']) {
    formattedContext += `## BUSINESS HOURS\n${chunksByType['business_hours'][0].pageContent}\n\n`;
  }
  
  // Add promotions
  if (chunksByType['promotion']) {
    formattedContext += `## PROMOTIONS\n${chunksByType['promotion'].map(doc => doc.pageContent).join('\n\n')}\n\n`;
  }
  
  // Add FAQs
  if (chunksByType['faq']) {
    formattedContext += `## FREQUENTLY ASKED QUESTIONS\n${chunksByType['faq'].map(doc => doc.pageContent).join('\n\n')}\n\n`;
  }
  
  // Add payment methods
  if (chunksByType['payment_methods']) {
    formattedContext += `## PAYMENT METHODS\n${chunksByType['payment_methods'][0].pageContent}\n\n`;
  }
  
  // Add any custom responses last (these are usually more specific)
  if (chunksByType['custom_response']) {
    formattedContext += `## CUSTOM RESPONSES\n${chunksByType['custom_response'].map(doc => doc.pageContent).join('\n\n')}\n\n`;
  }
  
  return formattedContext.trim();
}

// Initialize vector stores for all businesses
export async function initializeAllBusinessVectorStores(): Promise<void> {
  try {
    // Ensure database connection
    const db = await ensureDbConnection();
    
    // Get all business IDs
    const businessIds = await db
      .collection('businesses')
      .find({}, { projection: { _id: 1 } })
      .toArray();
    
    console.log(`Found ${businessIds.length} businesses to initialize vector stores for`);
    
    // Initialize vector stores in batches to avoid API rate limits
    const BATCH_SIZE = 5;
    for (let i = 0; i < businessIds.length; i += BATCH_SIZE) {
      const batch = businessIds.slice(i, i + BATCH_SIZE);
      console.log(`Processing batch ${Math.floor(i/BATCH_SIZE) + 1} of ${Math.ceil(businessIds.length/BATCH_SIZE)}`);
      
      // Process businesses sequentially to avoid overwhelming APIs
      for (const business of batch) {
        const businessId = business._id.toString();
        try {
          const documentCount = await indexBusinessDataToPinecone(businessId);
          console.log(`Indexed ${documentCount} documents for business ${businessId} in Pinecone`);
        } catch (error) {
          console.error(`Error initializing vector store for business ${businessId}:`, error);
        }
        
        // Small delay between businesses
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      
      // Small delay between batches
      if (i + BATCH_SIZE < businessIds.length) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
    
    console.log('All business vector stores initialized in Pinecone');
  } catch (error) {
    console.error('Error initializing all business vector stores:', error);
    throw error;
  }
} 