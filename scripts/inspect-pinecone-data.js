#!/usr/bin/env node

/**
 * This script examines the data in Pinecone to verify it contains all the fields from MongoDB
 */

require('dotenv').config();

// Check for environment variables
console.log('Environment check:');
console.log('- PINECONE_API_KEY:', process.env.PINECONE_API_KEY ? 'Set' : 'Not set');
console.log('- PINECONE_INDEX:', process.env.PINECONE_INDEX ? 'Set' : 'Not set');
console.log('- USE_PINECONE_RAG:', process.env.USE_PINECONE_RAG);

if (!process.env.PINECONE_API_KEY || !process.env.PINECONE_INDEX) {
  console.error('Error: PINECONE_API_KEY and PINECONE_INDEX must be defined in environment variables');
  process.exit(1);
}

// Import the Pinecone client
const { Pinecone } = require('@pinecone-database/pinecone');

// Main function
async function inspectPineconeData() {
  try {
    // Initialize Pinecone client
    const pc = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY
    });
    
    // Get the index
    const indexName = process.env.PINECONE_INDEX;
    const index = pc.index(indexName);

    // Get stats to see how many vectors we have
    console.log('Getting Pinecone index stats...');
    const stats = await index.describeIndexStats();
    console.log(`Total vectors in index: ${stats.totalVectorCount}`);
    console.log(`Namespaces: ${Object.keys(stats.namespaces || {}).join(', ') || 'None'}`);
    
    // Query for specific business data to inspect
    const businessId = process.argv[2] || '67c550f9946155c8a1630886'; // Use the business ID from command line or default
    console.log(`Fetching data for business ID: ${businessId}`);
    
    // Query for business profile data
    console.log('\nFetching business profile data...');
    const queryResult = await index.query({
      vector: new Array(1536).fill(0), // Use an empty vector
      topK: 10,
      filter: {
        businessId: businessId,
        type: 'business'
      },
      includeMetadata: true
    });
    
    // Display results
    console.log('\nBusiness Profile Data:');
    if (queryResult.matches && queryResult.matches.length > 0) {
      const metadata = queryResult.matches[0].metadata;
      console.log('Raw metadata:', metadata);
      
      try {
        const content = typeof metadata.content === 'string' 
          ? JSON.parse(metadata.content) 
          : metadata.content;
        
        console.log('\nFields in business profile data:');
        console.log(Object.keys(content).join(', '));
        
        console.log('\nSample Data:');
        console.log('- ID:', content._id);
        console.log('- Name:', content.business_name || content.name);
        console.log('- Category:', content.Business_Category || content.category);
        console.log('- Features:', Array.isArray(content.business_features) ? content.business_features.length + ' features' : 'Not available');
      } catch (err) {
        console.log('Could not parse content as JSON. Raw content:', metadata.content);
      }
    } else {
      console.log('No business profile data found');
    }
    
    // Fetch directly by IDs
    console.log('\nFetching specific vectors by ID...');
    try {
      const rawVectors = await index.fetch({
        ids: [`business-${businessId}`]
      });
      
      console.log(`\nRaw vectors found: ${Object.keys(rawVectors.vectors || {}).length}`);
      
      if (rawVectors.vectors && Object.keys(rawVectors.vectors).length > 0) {
        const firstVectorId = Object.keys(rawVectors.vectors)[0];
        const firstVector = rawVectors.vectors[firstVectorId];
        console.log(`\nSample vector (${firstVectorId}):`);
        console.log('- Metadata:', firstVector.metadata);
        
        try {
          if (firstVector.metadata && firstVector.metadata.content) {
            const content = typeof firstVector.metadata.content === 'string'
              ? JSON.parse(firstVector.metadata.content)
              : firstVector.metadata.content;
            
            console.log('- Parsed content fields:', Object.keys(content).join(', '));
          }
        } catch (err) {
          console.log('Could not parse content as JSON');
        }
      }
    } catch (err) {
      console.log('Error fetching specific vectors:', err.message);
    }
    
    // Get all match types
    console.log('\nFetching all vector types for this business...');
    try {
      // Create the request URL using PINECONE_HOST if available
      const host = process.env.PINECONE_HOST || `https://${process.env.PINECONE_INDEX}.svc.${process.env.PINECONE_ENVIRONMENT || 'gcp-starter'}.pinecone.io`;
      
      // Check both default and RAG namespace during transition
      const namespaces = ['', 'feed-ai-rag'];
      let allMatches = [];
      
      // Query each namespace
      for (const namespace of namespaces) {
        console.log(`Checking namespace: "${namespace}" (${namespace === '' ? 'default' : namespace})`);
        
        try {
          const response = await fetch(`${host}/query`, {
            method: 'POST',
            headers: {
              'Api-Key': process.env.PINECONE_API_KEY,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              vector: new Array(1536).fill(0),
              topK: 50,
              filter: { businessId: businessId },
              includeMetadata: true,
              namespace: namespace
            }),
          });
          
          if (!response.ok) {
            console.error(`Error querying namespace "${namespace}": ${response.statusText}`);
            continue;
          }
          
          const result = await response.json();
          console.log(`Found ${result.matches.length} vectors in namespace "${namespace}"`);
          allMatches = allMatches.concat(result.matches);
        } catch (error) {
          console.error(`Error querying namespace "${namespace}":`, error);
        }
      }
      
      // Group and count by type
      const typeCount = {};
      const vectorsByType = {};
      
      allMatches.forEach(match => {
        if (match.metadata && match.metadata.type) {
          const type = match.metadata.type;
          typeCount[type] = (typeCount[type] || 0) + 1;
          
          // Store the vectors by type for further inspection
          if (!vectorsByType[type]) {
            vectorsByType[type] = [];
          }
          vectorsByType[type].push(match);
        }
      });
      
      console.log('\nVector Types Summary:');
      Object.entries(typeCount).forEach(([type, count]) => {
        console.log(`- ${type}: ${count} vectors`);
      });
      
      // Inspect each type of vector
      console.log('\n=== DETAILED INSPECTION OF VECTOR TYPES ===');
      for (const [type, vectors] of Object.entries(vectorsByType)) {
        console.log(`\n## ${type.toUpperCase()} (${vectors.length} vectors)`);
        
        for (let i = 0; i < vectors.length; i++) {
          const vector = vectors[i];
          console.log(`\n### ${type} #${i+1}`);
          console.log('- ID:', vector.id);
          console.log('- Score:', vector.score);
          
          // Display metadata
          if (vector.metadata) {
            console.log('- Metadata:');
            for (const [key, value] of Object.entries(vector.metadata)) {
              if (key === 'content') {
                try {
                  // For content, attempt to parse as JSON or display raw if it fails
                  let parsed;
                  if (typeof value === 'string') {
                    // Remove any unexpected or control characters that might break JSON parsing
                    const cleanedValue = value
                      .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')  // Remove control characters
                      .replace(/\\(\r\n|\n|\r)/gm, ' ')  // Replace line breaks with spaces
                      .replace(/\\"/g, '"')  // Handle escaped quotes
                      .replace(/"/g, '"');  // Ensure straight quotes
                      
                    try {
                      parsed = JSON.parse(cleanedValue);
                    } catch (err) {
                      // If that fails, try a more aggressive approach
                      try {
                        // Try with additional quotes if missing
                        if (!cleanedValue.startsWith('{')) {
                          parsed = JSON.parse(`{${cleanedValue}}`);
                        } else {
                          throw err; // Rethrow if we can't fix it
                        }
                      } catch (innerErr) {
                        console.log(`  - ${key}: [Invalid JSON - showing raw string]`);
                        console.log(`    Raw content (first 200 chars): ${value.substring(0, 200)}...`);
                        continue; // Skip to next metadata item
                      }
                    }
                  } else {
                    parsed = value; // Already an object
                  }
                  
                  console.log(`  - ${key}: [Object with ${Object.keys(parsed).length} fields]`);
                  console.log('    Fields:', Object.keys(parsed).join(', '));
                  
                  // For service types, show more details
                  if (type === 'service' && parsed.name) {
                    console.log('    Service Name:', parsed.name);
                    console.log('    Description:', parsed.description ? parsed.description.substring(0, 100) + '...' : 'N/A');
                    console.log('    Price:', parsed.price);
                  }
                  
                  // For basic_info or business type, show business name
                  if ((type === 'basic_info' || type === 'business') && (parsed.business_name || parsed.name)) {
                    console.log('    Business Name:', parsed.business_name || parsed.name);
                    console.log('    Category:', parsed.Business_Category || parsed.category || 'N/A');
                    if (parsed._id) console.log('    ID:', parsed._id);
                  }
                } catch (err) {
                  console.log(`  - ${key}: [Error parsing JSON]`);
                  if (typeof value === 'string') {
                    console.log(`    Raw (first 150 chars): ${value.substring(0, 150)}...`);
                  }
                }
              } else if (typeof value === 'object') {
                console.log(`  - ${key}: ${JSON.stringify(value).substring(0, 100)}...`);
              } else {
                console.log(`  - ${key}: ${value}`);
              }
            }
          }
        }
      }
    } catch (error) {
      console.error('Error fetching vector types:', error);
    }
    
  } catch (error) {
    console.error('Error inspecting Pinecone data:', error);
    process.exit(1);
  }
}

// Execute the main function
inspectPineconeData(); 