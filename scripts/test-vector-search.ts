import { searchBusinesses } from '../app/lib/embeddings';
import { checkPineconeConnection } from '../app/lib/pinecone';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

async function testVectorSearch() {
  try {
    console.log('Testing vector search functionality...');

    // Check Pinecone connection
    console.log('Checking Pinecone connection...');
    const isPineconeConnected = await checkPineconeConnection();
    if (!isPineconeConnected) {
      throw new Error('Failed to connect to Pinecone');
    }

    // Test queries
    const testQueries = [
      'hair salon for women',
      'italian restaurant with outdoor seating',
      'emergency plumber available 24/7',
      'yoga studio with beginner classes',
      'pet grooming service that handles anxious dogs'
    ];

    for (const query of testQueries) {
      console.log(`\nTesting query: "${query}"`);
      
      // Perform vector search
      const results = await searchBusinesses(query, 5);
      
      console.log(`Found ${results.length} matches:`);
      results.forEach((result, index) => {
        if (!result.metadata) {
          console.log(`\n${index + 1}. [No metadata available]`);
          return;
        }

        const metadata = result.metadata as {
          name: string;
          category: string;
          description: string;
        };

        console.log(`\n${index + 1}. ${metadata.name}`);
        console.log(`   Category: ${metadata.category}`);
        console.log(`   Score: ${result.score?.toFixed(4) || 'N/A'}`);
        console.log(`   Description: ${metadata.description?.slice(0, 100)}...`);
      });
    }

    console.log('\nVector search testing completed successfully');
  } catch (error) {
    console.error('Error testing vector search:', error);
    process.exit(1);
  }
}

// Run the test
testVectorSearch(); 