require('dotenv').config();
const { Pinecone } = require('@pinecone-database/pinecone');

async function testPinecone() {
  try {
    console.log('Testing Pinecone connection...');
    console.log('API Key:', process.env.PINECONE_API_KEY ? 'Present' : 'Missing');
    console.log('Index:', process.env.PINECONE_INDEX);
    
    const pinecone = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY
    });

    console.log('Initialized Pinecone client');

    const indexes = await pinecone.listIndexes();
    console.log('Available indexes:', indexes);

    console.log('Successfully connected to Pinecone!');
  } catch (error) {
    console.error('Error connecting to Pinecone:', error);
    process.exit(1);
  }
}

testPinecone(); 