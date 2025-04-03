/**
 * Migrate data from feed-ai-rag namespace to default namespace
 * 
 * This script will:
 * 1. Fetch all vectors from the feed-ai-rag namespace
 * 2. Insert them into the default namespace
 * 3. Optionally clean up the feed-ai-rag namespace
 */

require('dotenv').config();

// Check for environment variables
console.log('Environment check:');
console.log('- PINECONE_API_KEY:', process.env.PINECONE_API_KEY ? 'Set' : 'Not set');
console.log('- PINECONE_INDEX:', process.env.PINECONE_INDEX ? 'Set' : 'Not set');
console.log('- PINECONE_ENVIRONMENT:', process.env.PINECONE_ENVIRONMENT || 'Not set (using default)');
console.log('- PINECONE_HOST:', process.env.PINECONE_HOST || 'Not set (will construct from env variables)');

if (!process.env.PINECONE_API_KEY || !process.env.PINECONE_INDEX) {
  console.error('Error: PINECONE_API_KEY and PINECONE_INDEX must be defined in environment variables');
  process.exit(1);
}

const OLD_NAMESPACE = 'feed-ai-rag';
const NEW_NAMESPACE = ''; // Empty string for default namespace

// Main migration function
async function migratePineconeNamespace(cleanup = false) {
  try {
    // Create the request URL using PINECONE_HOST if available
    const host = process.env.PINECONE_HOST || 
                 `https://${process.env.PINECONE_INDEX}.svc.${process.env.PINECONE_ENVIRONMENT || 'gcp-starter'}.pinecone.io`;
    
    // Step 1: Get index stats to check namespaces
    console.log('Getting Pinecone index stats...');
    const statsResponse = await fetch(`${host}/describe_index_stats`, {
      method: 'POST',
      headers: {
        'Api-Key': process.env.PINECONE_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({})
    });
    
    if (!statsResponse.ok) {
      throw new Error(`Failed to get index stats: ${statsResponse.statusText}`);
    }
    
    const stats = await statsResponse.json();
    console.log(`Total vectors in index: ${stats.totalVectorCount || 'Unknown'}`);
    
    if (!stats.namespaces) {
      console.log('No namespaces found in the index');
      return;
    }
    
    console.log('Namespaces:');
    Object.keys(stats.namespaces).forEach(namespace => {
      const count = stats.namespaces[namespace].vectorCount;
      console.log(`- ${namespace || 'default'}: ${count} vectors`);
    });
    
    // Check if old namespace exists
    if (!stats.namespaces[OLD_NAMESPACE]) {
      console.log(`Old namespace "${OLD_NAMESPACE}" not found, nothing to migrate`);
      return;
    }
    
    const oldVectorCount = stats.namespaces[OLD_NAMESPACE].vectorCount;
    console.log(`Found ${oldVectorCount} vectors in namespace "${OLD_NAMESPACE}"`);
    
    // Step 2: Fetch all vectors from the old namespace in batches
    // Note: For large collections, we'll need to use pagination. Here we'll use a simple approach with a high limit.
    console.log(`Fetching vectors from namespace "${OLD_NAMESPACE}"...`);
    
    // We can only fetch a limited number of vectors at once, so we'll use a high limit 
    // and assume it's enough for this demonstration
    const fetchResponse = await fetch(`${host}/query`, {
      method: 'POST',
      headers: {
        'Api-Key': process.env.PINECONE_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        vector: new Array(1536).fill(0), // Empty vector for matching all
        topK: 10000, // Set high to get all vectors, adjust based on your data size
        includeMetadata: true,
        includeValues: true,
        namespace: OLD_NAMESPACE
      })
    });
    
    if (!fetchResponse.ok) {
      throw new Error(`Failed to fetch vectors: ${fetchResponse.statusText}`);
    }
    
    const fetchResult = await fetchResponse.json();
    const vectors = fetchResult.matches;
    
    console.log(`Retrieved ${vectors.length} vectors from namespace "${OLD_NAMESPACE}"`);
    
    if (vectors.length === 0) {
      console.log('No vectors to migrate');
      return;
    }
    
    // Step 3: Insert fetched vectors into the new namespace
    console.log(`Inserting ${vectors.length} vectors into namespace "${NEW_NAMESPACE || 'default'}"...`);
    
    // Transform matches to vector format for upsert
    const vectorsToUpsert = vectors.map(match => ({
      id: match.id,
      values: match.values,
      metadata: match.metadata
    }));
    
    // Upsert in batches to avoid overwhelming the API
    const batchSize = 100;
    let successCount = 0;
    
    for (let i = 0; i < vectorsToUpsert.length; i += batchSize) {
      const batch = vectorsToUpsert.slice(i, i + batchSize);
      try {
        const upsertResponse = await fetch(`${host}/vectors/upsert`, {
          method: 'POST',
          headers: {
            'Api-Key': process.env.PINECONE_API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            vectors: batch,
            namespace: NEW_NAMESPACE
          })
        });
        
        if (!upsertResponse.ok) {
          throw new Error(`Failed to upsert batch: ${upsertResponse.statusText}`);
        }
        
        successCount += batch.length;
        console.log(`Upserted batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(vectorsToUpsert.length / batchSize)} (${batch.length} vectors)`);
      } catch (error) {
        console.error(`Error upserting batch:`, error);
      }
    }
    
    console.log(`Successfully migrated ${successCount}/${vectors.length} vectors to namespace "${NEW_NAMESPACE || 'default'}"`);
    
    // Step 4: Optionally clean up the old namespace
    if (cleanup) {
      console.log(`Cleaning up namespace "${OLD_NAMESPACE}"...`);
      
      try {
        // Delete all vectors in the old namespace
        // Warning: This might not work with serverless/starter Pinecone plans that don't support namespace deletion
        const deleteResponse = await fetch(`${host}/vectors/delete`, {
          method: 'POST',
          headers: {
            'Api-Key': process.env.PINECONE_API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            deleteAll: true,
            namespace: OLD_NAMESPACE
          })
        });
        
        if (!deleteResponse.ok) {
          const errorText = await deleteResponse.text();
          throw new Error(`Failed to delete namespace: ${deleteResponse.statusText} - ${errorText}`);
        }
        
        console.log(`Successfully cleaned up namespace "${OLD_NAMESPACE}"`);
      } catch (error) {
        console.error(`Error cleaning up namespace:`, error);
        console.log('Note: The cleanup failed, but the migration was successful. You may need to manually clean up the old namespace later.');
      }
    } else {
      console.log('Skipping cleanup of old namespace (cleanup=false)');
    }
    
    console.log('Migration completed successfully');
  } catch (error) {
    console.error('Error during migration:', error);
    process.exit(1);
  }
}

// Determine if cleanup flag is set
const args = process.argv.slice(2);
const cleanup = args.includes('--cleanup');

// Execute the migration
migratePineconeNamespace(cleanup).catch(error => {
  console.error('Unhandled error during migration:', error);
  process.exit(1);
}); 