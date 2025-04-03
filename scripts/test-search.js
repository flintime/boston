require('dotenv').config();
const { Pinecone } = require('@pinecone-database/pinecone');
const OpenAI = require('openai');

// Initialize clients
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY
});

async function generateEmbedding(text) {
  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: text.slice(0, 8191), // Ensure we stay within the token limit
    encoding_format: "float"
  });
  return response.data[0].embedding;
}

async function searchBusinesses() {
  const pineconeIndex = pinecone.index(process.env.PINECONE_INDEX);
  
  try {
    // Test queries
    const queries = [
      "hair salon for women",
      "italian restaurant with outdoor seating",
      "yoga studio for beginners",
      "pet grooming service"
    ];

    for (const query of queries) {
      console.log(`\nSearching for: "${query}"`);
      
      // Generate embedding for the query
      const queryEmbedding = await generateEmbedding(query);
      
      // Search in Pinecone
      const results = await pineconeIndex.query({
        vector: queryEmbedding,
        topK: 3,
        includeMetadata: true
      });

      console.log(`Found ${results.matches.length} matches:`);
      
      results.matches.forEach((match, i) => {
        console.log(`\n${i + 1}. ${match.metadata.name}`);
        console.log(`   Category: ${match.metadata.category}`);
        console.log(`   Score: ${match.score.toFixed(4)}`);
        console.log(`   Location: ${match.metadata.city}, ${match.metadata.state}`);
        console.log(`   Description: ${match.metadata.description.slice(0, 100)}...`);
      });
    }

  } catch (error) {
    console.error('Error during search:', error);
    process.exit(1);
  }
}

// Run the search test
searchBusinesses(); 