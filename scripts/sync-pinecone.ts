/**
 * Sync Business Data to Local Vector Store
 * 
 * This script will synchronize all business data from MongoDB to the local vector store
 */

import { syncAllBusinessesToPinecone } from '../app/lib/pinecone-api';
import { initVectorStore } from '../app/lib/local-vector-store';
import fs from 'fs';
import path from 'path';
import { config } from 'dotenv';
import dbConnect from '../app/lib/db';

// Load environment variables from both .env and .env.local
config({ path: path.resolve(process.cwd(), '.env') });
config({ path: path.resolve(process.cwd(), '.env.local') });

// Print environment check
console.log('Environment check:');
console.log('- MONGODB_URI:', process.env.MONGODB_URI ? 'Set' : 'Not set');
console.log('- OPENAI_API_KEY:', process.env.OPENAI_API_KEY ? 'Set' : 'Not set');

// Define log file path
const LOG_DIR = path.join(process.cwd(), 'logs');
const LOG_FILE = path.join(LOG_DIR, 'vector-store-sync.log');

// Ensure log directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

// Add timestamp to logs
const timestamp = new Date().toISOString();
const logEntry = `\n[${timestamp}] Starting vector store sync...\n`;

// Append to log file
fs.appendFileSync(LOG_FILE, logEntry);

// Redirect console output to log file
const originalConsoleLog = console.log;
const originalConsoleError = console.error;

console.log = function(message) {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] ${message}\n`;
  fs.appendFileSync(LOG_FILE, logLine);
  originalConsoleLog(message);
};

console.error = function(message) {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] ERROR: ${message}\n`;
  fs.appendFileSync(LOG_FILE, logLine);
  originalConsoleError(message);
};

// Initialize the vector store before sync
async function runSync() {
  try {
    // Connect to MongoDB
    await dbConnect();
    
    // Initialize the vector store
    await initVectorStore();
    
    // Run the sync
    console.log('Starting sync of all businesses to the local vector store...');
    const results = await syncAllBusinessesToPinecone();
    
    console.log(`Sync completed. Results: ${results.success} successful, ${results.failed} failed out of ${results.total} total`);
    
    // Log completion
    const completeTimestamp = new Date().toISOString();
    fs.appendFileSync(LOG_FILE, `[${completeTimestamp}] Vector store sync completed\n`);
    
    process.exit(0);
  } catch (error) {
    console.error(`Error during vector store sync: ${error}`);
    process.exit(1);
  }
}

// Run the sync
runSync(); 