/**
 * Pinecone API utilities
 * This module provides functions for the API routes to interact with Pinecone
 */

import mongoose from 'mongoose';
import dbConnect from '@/lib/db';
import { index as pineconeIndex } from './pinecone';
import { Pinecone } from '@pinecone-database/pinecone';

// Define a constant for the unified namespace - use this for ALL operations
export const UNIFIED_NAMESPACE = ''; // Use empty string for default namespace

/**
 * Get a Pinecone client instance
 * 
 * @returns Pinecone client
 */
async function getPineconeClient() {
  if (!process.env.PINECONE_API_KEY) {
    throw new Error('PINECONE_API_KEY is not defined');
  }
  
  return new Pinecone({
    apiKey: process.env.PINECONE_API_KEY
  });
}

/**
 * Synchronize a specific business with Pinecone
 * 
 * @param businessId The ID of the business to synchronize
 * @returns The number of documents indexed
 */
export async function syncBusinessToPinecone(businessId: string): Promise<number> {
  console.log(`[Pinecone API] Starting sync for business ${businessId}`);
  
  try {
    // Initialize Pinecone client
    const pinecone = await getPineconeClient();
    const pineconeIndex = pinecone.index(process.env.PINECONE_INDEX as string);
    
    // Delete existing vectors for this business
    try {
      console.log(`[Pinecone API] Deleting existing vectors for business ${businessId}`);
      
      // First, query to find all vector IDs for this business
      const queryResult = await pineconeIndex.query({
        vector: new Array(1536).fill(0),
        filter: { businessId: businessId },
        topK: 1000,
        includeMetadata: false
      });
      
      // Collect IDs to delete
      const vectorIds = queryResult.matches.map(match => match.id);
      
      if (vectorIds.length > 0) {
        // Delete in batches to avoid overwhelming the API
        const batchSize = 100;
        for (let i = 0; i < vectorIds.length; i += batchSize) {
          const batch = vectorIds.slice(i, i + batchSize);
          
          // Use deleteOne for each ID instead of deleteMany to avoid namespace issues
          for (const id of batch) {
            try {
              await pineconeIndex.deleteOne(id);
            } catch (deleteError: any) {
              console.log(`[Pinecone API] Error deleting vector ${id}: ${deleteError.message}`);
            }
          }
          
          console.log(`[Pinecone API] Deleted batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(vectorIds.length / batchSize)} (${batch.length} vectors)`);
        }
        console.log(`[Pinecone API] Successfully deleted ${vectorIds.length} existing vectors for business ${businessId}`);
      } else {
        console.log(`[Pinecone API] No existing vectors found for business ${businessId}`);
      }
    } catch (error: any) {
      console.log(`[Pinecone API] Error deleting vectors: ${error.message}`);
    }
    
    // Connect to the database
    await dbConnect();
    
    // Import the Business model
    const { Business } = await import('../../models/Business');
    
    // Get the business data
    const business = await Business.findById(businessId).lean();
    if (!business) {
      console.error(`[Pinecone API] Business with ID ${businessId} not found`);
      throw new Error(`Business with ID ${businessId} not found`);
    }
    console.log(`[Pinecone API] Found business: ${business.business_name}`);
    
    // Use a type assertion to handle all possible business fields
    const businessData = business as any;
    
    // Create vectors for the business data
    const vectors = [];
    
    // Basic business info
    vectors.push({
      id: `rag-${businessId}-basic_info-${Date.now()}`,
      values: new Array(1536).fill(0), // Placeholder for embedding
      metadata: {
        businessId,
        type: 'basic_info',
        source: 'business_profile',
        content: `Business Name: ${businessData.business_name}\nDescription: ${businessData.description || 'Not provided'}\nCategory: ${businessData.Business_Category || 'Not specified'}`
      }
    });
    
    // Contact info
    if (businessData.address || businessData.phone || businessData.email) {
      vectors.push({
        id: `rag-${businessId}-contact_info-${Date.now()}`,
        values: new Array(1536).fill(0), // Placeholder for embedding
        metadata: {
          businessId,
          type: 'contact_info',
          source: 'business_profile',
          content: `Address: ${businessData.address || 'Not provided'}\nPhone: ${businessData.phone || 'Not provided'}\nEmail: ${businessData.email || 'Not provided'}\nWebsite: ${businessData.Website || 'Not provided'}`
        }
      });
    }
    
    // Services with complete information
    if (businessData.services && businessData.services.length > 0) {
      console.log(`[Pinecone API] Processing ${businessData.services.length} services`);
      businessData.services.forEach((service: any, index: number) => {
        const serviceId = service._id?.toString() || index.toString();
        vectors.push({
          id: `rag-${businessId}-service-${serviceId}`,
          values: new Array(1536).fill(0), // Placeholder for embedding
          metadata: {
            businessId,
            type: 'service',
            source: 'services',
            serviceId: serviceId,
            content: `Service: ${service.name}\nDescription: ${service.description || 'Not provided'}\nPrice: $${service.price || '0'}\nDuration: ${service.duration || '0'} minutes`
          }
        });
      });
    }
    
    // FAQs if available
    if (businessData.faqs && businessData.faqs.length > 0) {
      console.log(`[Pinecone API] Processing ${businessData.faqs.length} FAQs`);
      businessData.faqs.forEach((faq: any, index: number) => {
        const faqId = faq._id?.toString() || index.toString();
        vectors.push({
          id: `rag-${businessId}-faq-${faqId}`,
          values: new Array(1536).fill(0), // Placeholder for embedding
          metadata: {
            businessId,
            type: 'faq',
            source: 'faqs',
            faqId: faqId,
            content: `Question: ${faq.question}\nAnswer: ${faq.answer}`
          }
        });
      });
    }
    
    // Business features if available
    if (businessData.business_features && businessData.business_features.length > 0) {
      console.log(`[Pinecone API] Processing ${businessData.business_features.length} business features`);
      vectors.push({
        id: `rag-${businessId}-features-${Date.now()}`,
        values: new Array(1536).fill(0), // Placeholder for embedding
        metadata: {
          businessId,
          type: 'features',
          source: 'business_features',
          content: `Business Features:\n${businessData.business_features.join('\n')}`
        }
      });
    }
    
    // Also check for AI feed data
    try {
      // Update the import path for AIFeed model
      const AIFeed = mongoose.model('AIFeed');
      const feedDataResult = await AIFeed.findOne({ businessId }).lean();
      
      // Use type assertion to handle the AIFeed data
      const feedData = feedDataResult as any;
      
      if (feedData) {
        console.log(`[Pinecone API] Found AI feed data for business ${businessId}`);
        
        // Process promotions
        if (feedData.promotions && Array.isArray(feedData.promotions) && feedData.promotions.length > 0) {
          console.log(`[Pinecone API] Processing ${feedData.promotions.length} promotions`);
          feedData.promotions.forEach((promo: any, index: number) => {
            const promoId = promo._id?.toString() || index.toString();
            vectors.push({
              id: `rag-${businessId}-promotion-${promoId}`,
              values: new Array(1536).fill(0), // Placeholder for embedding
              metadata: {
                businessId,
                type: 'promotion',
                source: 'feed_ai',
                promoId: promoId,
                content: `Promotion: ${promo.name}\nDescription: ${promo.description}\nDiscount: ${promo.discountValue}${promo.discountType === 'percentage' ? '%' : ' dollars'}\nValid until: ${promo.validUntil}\nFirst-time customers only: ${promo.isFirstTimeOnly ? 'Yes' : 'No'}`
              }
            });
          });
        }
        
        // Process custom responses
        if (feedData.customResponses && Array.isArray(feedData.customResponses) && feedData.customResponses.length > 0) {
          console.log(`[Pinecone API] Processing ${feedData.customResponses.length} custom responses`);
          feedData.customResponses.forEach((response: any, index: number) => {
            const responseId = response._id?.toString() || index.toString();
            vectors.push({
              id: `rag-${businessId}-custom_response-${responseId}`,
              values: new Array(1536).fill(0), // Placeholder for embedding
              metadata: {
                businessId,
                type: 'custom_response',
                source: 'feed_ai',
                responseId: responseId,
                content: `Trigger: ${response.trigger}\nResponse: ${response.response}`
              }
            });
          });
        }
        
        // Process business hours
        if (feedData.businessHours) {
          const formattedHours = formatBusinessHours(feedData.businessHours);
          vectors.push({
            id: `rag-${businessId}-business_hours-${Date.now()}`,
            values: new Array(1536).fill(0), // Placeholder for embedding
            metadata: {
              businessId,
              type: 'business_hours',
              source: 'feed_ai',
              content: `Business Hours:\n${formattedHours}`
            }
          });
        }
        
        // Process payment methods
        if (feedData.paymentMethods && feedData.paymentMethods.length > 0) {
          const paymentInfo = feedData.paymentMethods
            .filter((method: any) => method.enabled)
            .map((method: any) => `${method.type}${method.details ? `: ${method.details}` : ''}`)
            .join('\n');
          
          vectors.push({
            id: `rag-${businessId}-payment_methods-${Date.now()}`,
            values: new Array(1536).fill(0), // Placeholder for embedding
            metadata: {
              businessId,
              type: 'payment_methods',
              source: 'feed_ai',
              content: `Accepted Payment Methods:\n${paymentInfo}`
            }
          });
        }
      }
    } catch (error: any) {
      console.log(`[Pinecone API] No AI feed found or error fetching feed: ${error.message}`);
    }
    
    // Upsert vectors to Pinecone
    try {
      console.log(`[Pinecone API] Upserting ${vectors.length} vectors to Pinecone`);
      
      // Upsert vectors in batches of 100 to avoid overwhelming the API
      const batchSize = 100;
      for (let i = 0; i < vectors.length; i += batchSize) {
        const batch = vectors.slice(i, i + batchSize);
        
        // Use the standard SDK upsert with array format
        await pineconeIndex.upsert(batch);
        
        console.log(`[Pinecone API] Upserted batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(vectors.length / batchSize)}`);
      }
      
      console.log(`[Pinecone API] Successfully upserted ${vectors.length} vectors for business ${businessId}`);
      return vectors.length;
    } catch (error) {
      console.error(`[Pinecone API] Error upserting vectors for business ${businessId}:`, error);
      throw error;
    }
  } catch (error) {
    console.error(`[Pinecone API] Error in syncBusinessToPinecone:`, error);
    throw error;
  }
}

// Helper function to format business hours
function formatBusinessHours(hours: any): string {
  if (!hours) return 'Not provided';
  
  const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  let formattedHours = '';
  
  daysOfWeek.forEach(day => {
    if (hours[day]) {
      const dayHours = hours[day];
      if (dayHours && dayHours.isOpen) {
        formattedHours += `${day.charAt(0).toUpperCase() + day.slice(1)}: ${dayHours.open} - ${dayHours.close}\n`;
      } else {
        formattedHours += `${day.charAt(0).toUpperCase() + day.slice(1)}: Closed\n`;
      }
    }
  });
  
  return formattedHours || 'Not provided';
}

/**
 * Synchronize all businesses with Pinecone
 * 
 * @returns Statistics about the synchronization
 */
export async function syncAllBusinessesToPinecone(): Promise<{
  total: number;
  success: number;
  failed: number;
}> {
  console.log(`[Pinecone API] Starting sync for all businesses`);
  
  try {
    // Connect to the database
    await dbConnect();
    console.log(`[Pinecone API] Connected to database`);
    
    // Import the Business model
    const { Business } = await import('../../models/Business');
    console.log(`[Pinecone API] Imported Business model`);
    
    // Get all businesses
    console.log(`[Pinecone API] Fetching all businesses`);
    const businesses = await Business.find({}).lean();
    console.log(`[Pinecone API] Found ${businesses.length} businesses`);
    
    // Track results
    const results = {
      total: businesses.length,
      success: 0,
      failed: 0
    };
    
    // Process each business
    for (const business of businesses) {
      const businessId = business._id.toString();
      try {
        console.log(`[Pinecone API] Processing business ${businessId} (${business.business_name || 'unnamed'})`);
        const count = await syncBusinessToPinecone(businessId);
        console.log(`[Pinecone API] Synchronized business ${businessId} with ${count} documents`);
        results.success++;
      } catch (error) {
        console.error(`[Pinecone API] Error synchronizing business ${businessId}:`, error);
        results.failed++;
      }
    }
    
    console.log(`[Pinecone API] Sync complete. Results: ${results.success} successful, ${results.failed} failed out of ${results.total} total`);
    return results;
  } catch (error) {
    console.error(`[Pinecone API] Error in syncAllBusinessesToPinecone:`, error);
    throw error;
  }
}