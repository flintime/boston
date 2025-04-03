#!/usr/bin/env node

/**
 * This script is meant to be run directly by PM2
 * It uses the sync script to update Pinecone vectors
 */

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

// Function to log with timestamp
function log(message) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${message}`);
}

// Get the project root directory
const projectRoot = path.resolve(__dirname, '..');

// Ensure logs directory exists
const logsDir = path.join(projectRoot, 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir);
}

// Log file paths
const logFilePath = path.join(logsDir, 'pinecone-sync.log');
const errorLogFilePath = path.join(logsDir, 'pinecone-sync-error.log');

// Check if a specific business ID was provided
const businessId = process.env.BUSINESS_ID;
let syncMode = 'all businesses';
let extraArgs = '';

if (businessId) {
  syncMode = `business ${businessId}`;
  extraArgs = `--businessId=${businessId}`;
}

// Run the sync script
log(`Starting Pinecone sync for ${syncMode}...`);

try {
  // Check if we're in production
  const isProduction = process.env.NODE_ENV === 'production';
  
  // Command to run
  const command = isProduction 
    ? `node dist/scripts/sync-pinecone.js ${extraArgs}`
    : `npx tsx scripts/sync-pinecone.ts ${extraArgs}`;
  
  // Execute the command
  log(`Executing: ${command}`);
  const output = execSync(command, { 
    cwd: projectRoot,
    encoding: 'utf8'
  });
  
  // Log the output
  log('Sync completed successfully');
  fs.appendFileSync(logFilePath, `\n[${new Date().toISOString()}] SYNC SUCCESS (${syncMode})\n${output}\n`);
} catch (error) {
  // Log the error
  log(`Sync failed: ${error.message}`);
  fs.appendFileSync(
    errorLogFilePath, 
    `\n[${new Date().toISOString()}] SYNC ERROR (${syncMode})\n${error.message}\n${error.stderr || ''}\n`
  );
  
  // Exit with error code
  process.exit(1);
}

// Exit successfully
log('Pinecone sync process completed');
process.exit(0); 