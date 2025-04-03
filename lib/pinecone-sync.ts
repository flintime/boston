import mongoose, { Document } from 'mongoose';
import { generateEmbedding, upsertToPinecone, deleteFromPinecone } from './pinecone-client';
import { IBusiness } from '../models/Business';

// Create and export the Business model
const businessSchema = new mongoose.Schema<IBusiness>({
  business_name: String,
  email: String,
  password: String,
  phone: Number,
  address: String,
  city: String,
  state: String,
  zip_code: Number,
  Website: String,
  description: String,
  Business_Category: String,
  Business_Subcategories: [String],
  business_features: [String],
  services: [String],
  location: {
    type: String,
    coordinates: [Number]
  }
}, {
  collection: 'businesses' // Explicitly set collection name
});

export const Business = mongoose.model<IBusiness>('Business', businessSchema);

// Function to connect to MongoDB
async function connectToMongoDB() {
  try {
    if (mongoose.connection.readyState === 0) {
      console.log('Connecting to MongoDB...');
      // Parse the MongoDB URI to replace 'admin' with the actual database name
      const mongoUri = process.env.MONGODB_URI as string;
      const modifiedUri = mongoUri.replace('/admin?', '/flintime?');
      await mongoose.connect(modifiedUri, {
        dbName: 'flintime' // Explicitly specify the database name
      });
      console.log('Connected to MongoDB successfully');
      
      // Log the current database name
      const dbName = mongoose.connection.db?.databaseName;
      console.log('Connected to database:', dbName);
      
      // Log available collections
      const collections = await mongoose.connection.db?.collections();
      console.log('Available collections:', collections?.map(c => c.collectionName));
    }
  } catch (error) {
    console.error('Error connecting to MongoDB:', error);
    throw error;
  }
}

// Function to generate business text for embedding
function generateBusinessText(business: IBusiness): string {
  return `
    Business Name: ${business.business_name}
    Category: ${business.Business_Category}
    Description: ${business.description}
    Exact Services: ${business.services?.join(' | ')}
    Location: ${business.address}, ${business.city}, ${business.state} ${business.zip_code}
  `.trim();
}

// Function to create metadata for Pinecone
function createPineconeMetadata(business: IBusiness) {
  const metadata: Record<string, string | number | string[]> = {
    name: business.business_name,
    category: business.Business_Category,
    exact_services: business.services || [],
    address: business.address,
    city: business.city,
    state: business.state,
    zip_code: business.zip_code,
    phone: business.phone,
    email: business.email,
    website: business.Website || '',
    coordinates: business.location?.coordinates?.join(',') || ''
  };

  return metadata;
}

// Function to sync a single business to Pinecone
export async function syncBusinessToPinecone(business: IBusiness & Document): Promise<boolean> {
  try {
    // Only sync businesses that have explicit services listed
    if (!business.services || business.services.length === 0) {
      console.log(`Skipping business ${business.business_name} - no explicit services listed`);
      return false;
    }

    const businessText = generateBusinessText(business);
    const embedding = await generateEmbedding(businessText);
    const metadata = createPineconeMetadata(business);
    
    return await upsertToPinecone(business._id.toString(), embedding, metadata);
  } catch (error) {
    console.error(`Error syncing business ${business.business_name} to Pinecone:`, error);
    return false;
  }
}

// Function to delete a business from Pinecone
export async function deleteBusinessFromPinecone(businessId: string): Promise<boolean> {
  return deleteFromPinecone(businessId);
}

// Function to update a business in Pinecone
export async function updateBusinessInPinecone(business: IBusiness & Document): Promise<boolean> {
  return syncBusinessToPinecone(business);
}

// Function to perform initial sync of all businesses
export async function performInitialSync(): Promise<void> {
  try {
    await connectToMongoDB();
    
    console.log('Starting initial sync of businesses...');
    console.log('Current database:', mongoose.connection.db?.databaseName);
    
    // First check if we can access the collection
    const collections = await mongoose.connection.db?.collections();
    const collectionNames = collections?.map(c => c.collectionName);
    console.log('Available collections:', collectionNames);
    
    // Try to get a count first
    const count = await Business.countDocuments();
    console.log(`Total business documents in collection: ${count}`);
    
    // Now try to fetch all businesses
    const businesses = await Business.find({});
    
    console.log(`Found ${businesses.length} businesses to sync`);
    if (businesses.length === 0) {
      console.log('No businesses found. This might indicate:');
      console.log('1. The collection is empty');
      console.log('2. We\'re connected to the wrong database');
      console.log('3. The model name or collection name is incorrect');
      return;
    }
    
    let successCount = 0;
    let failureCount = 0;

    for (const business of businesses) {
      try {
        const success = await syncBusinessToPinecone(business);
        if (success) {
          successCount++;
        } else {
          failureCount++;
        }
      } catch (error) {
        console.error(`Error syncing business ${business.business_name}:`, error);
        failureCount++;
      }
    }

    console.log(`Initial sync completed:
      - Total businesses: ${businesses.length}
      - Successfully synced: ${successCount}
      - Failed to sync: ${failureCount}
    `);
  } catch (error) {
    console.error('Error performing initial sync:', error);
    throw error;
  }
}

// Function to start the sync service
export async function startPineconeSyncService() {
  try {
    await connectToMongoDB();
    
    // Perform initial sync
    await performInitialSync();
    
    // Start change stream
    console.log('Starting change stream...');
    const changeStream = Business.watch([], {
      fullDocument: 'updateLookup'
    });

    changeStream.on('change', async (change) => {
      try {
        switch (change.operationType) {
          case 'insert':
          case 'update':
          case 'replace':
            if (change.fullDocument) {
              await syncBusinessToPinecone(change.fullDocument);
            }
            break;
          
          case 'delete':
            if (change.documentKey._id) {
              await deleteBusinessFromPinecone(change.documentKey._id.toString());
            }
            break;
        }
      } catch (error) {
        console.error('Error processing change stream event:', error);
      }
    });

    changeStream.on('error', (error) => {
      console.error('Error in change stream:', error);
    });

    console.log('Change stream started successfully');
    return changeStream;
  } catch (error) {
    console.error('Error starting Pinecone sync service:', error);
    throw error;
  }
} 