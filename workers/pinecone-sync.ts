import { config } from 'dotenv';
import { resolve } from 'path';
import { register } from 'ts-node';

// Register ts-node for module resolution
register({
  transpileOnly: true,
  compilerOptions: {
    module: 'commonjs',
    moduleResolution: 'node'
  }
});

// Load environment variables from .env file
config({ path: resolve(__dirname, '../.env') });

import { startPineconeSyncService } from '../lib/pinecone-sync';

// Verify required environment variables
const requiredEnvVars = [
  'OPENAI_API_KEY',
  'PINECONE_API_KEY',
  'PINECONE_INDEX',
  'MONGODB_URI'
];

const missingEnvVars = requiredEnvVars.filter(varName => !process.env[varName]);

if (missingEnvVars.length > 0) {
  console.error('Missing required environment variables:', missingEnvVars);
  process.exit(1);
}

async function startWorker() {
  try {
    console.log('Starting Pinecone sync worker...');
    console.log('Environment variables loaded:', {
      hasOpenAIKey: !!process.env.OPENAI_API_KEY,
      hasPineconeKey: !!process.env.PINECONE_API_KEY,
      hasPineconeIndex: !!process.env.PINECONE_INDEX,
      hasMongoDBUri: !!process.env.MONGODB_URI
    });
    
    // Start the sync service
    const changeStream = await startPineconeSyncService();
    
    // Handle process termination
    process.on('SIGTERM', async () => {
      console.log('Received SIGTERM signal. Closing change stream...');
      await changeStream.close();
      process.exit(0);
    });

    process.on('SIGINT', async () => {
      console.log('Received SIGINT signal. Closing change stream...');
      await changeStream.close();
      process.exit(0);
    });

    console.log('Pinecone sync worker is running');
  } catch (error) {
    console.error('Error in Pinecone sync worker:', error);
    process.exit(1);
  }
}

// Start the worker
startWorker().catch(error => {
  console.error('Fatal error in Pinecone sync worker:', error);
  process.exit(1);
}); 