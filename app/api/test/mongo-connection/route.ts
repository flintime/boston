import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/app/lib/db';
import mongoose from 'mongoose';
import dns from 'dns';
import { promisify } from 'util';

const dnsLookup = promisify(dns.lookup);

interface ConfigCheck {
  hasMongoURI: boolean;
  mongoURIPrefix: string;
  error?: string;
}

interface MongoStatus {
  readyState: number;
  readyStateText: string;
  connectionTimeMs?: number;
}

interface DiagnosticResults {
  success: boolean;
  mongoStatus: MongoStatus;
  dbConnectionAttempt: any;
  dnsLookup: any;
  configCheck: ConfigCheck;
  error: any;
}

export async function GET(request: NextRequest) {
  const results: DiagnosticResults = {
    success: false,
    mongoStatus: {
      readyState: mongoose.connection.readyState,
      readyStateText: getReadyStateText(mongoose.connection.readyState),
    },
    dbConnectionAttempt: null,
    dnsLookup: null,
    configCheck: {
      hasMongoURI: !!process.env.MONGODB_URI,
      mongoURIPrefix: process.env.MONGODB_URI ? process.env.MONGODB_URI.substring(0, 10) + '...' : 'Not configured',
    },
    error: null,
  };

  try {
    // Check if we can extract the hostname from MongoDB URI
    let hostname = '';
    try {
      if (process.env.MONGODB_URI) {
        const url = new URL(process.env.MONGODB_URI.replace('mongodb://', 'http://').replace('mongodb+srv://', 'http://'));
        hostname = url.hostname;
        
        // Add DNS lookup test
        try {
          const dnsResult = await dnsLookup(hostname);
          results.dnsLookup = {
            hostname,
            ip: dnsResult.address,
            family: dnsResult.family
          };
        } catch (dnsError: any) {
          results.dnsLookup = {
            hostname,
            error: dnsError.message
          };
        }
      }
    } catch (urlError: any) {
      if (!results.configCheck) results.configCheck = {} as ConfigCheck;
      results.configCheck.error = `Failed to parse MongoDB URI: ${urlError.message}`;
    }

    // Start timestamp for connection timing
    const startTime = Date.now();
    
    // Make a fresh connection attempt
    await dbConnect();
    
    const endTime = Date.now();
    const connectionTimeMs = endTime - startTime;
    
    // Get status after connection attempt
    results.mongoStatus = {
      readyState: mongoose.connection.readyState,
      readyStateText: getReadyStateText(mongoose.connection.readyState),
      connectionTimeMs,
    };

    // If connected, try a simple query
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      try {
        const dbNames = await mongoose.connection.db.admin().listDatabases();
        results.dbConnectionAttempt = {
          success: true,
          databases: dbNames.databases.map((db: any) => db.name).slice(0, 5),
          timing: {
            connectionTimeMs
          }
        };
        results.success = true;
      } catch (dbError: any) {
        results.dbConnectionAttempt = {
          success: false,
          error: dbError.message,
          timing: {
            connectionTimeMs
          }
        };
      }
    } else {
      results.dbConnectionAttempt = {
        success: false,
        error: `Connection not ready (state: ${results.mongoStatus.readyStateText}) or db not available`,
        timing: {
          connectionTimeMs
        }
      };
    }
  } catch (error: any) {
    results.error = {
      message: error.message,
      name: error.name,
      stack: error.stack?.split('\n').slice(0, 3),
      code: error.code
    };
  }

  return NextResponse.json(results);
}

function getReadyStateText(state: number): string {
  switch (state) {
    case 0: return 'disconnected';
    case 1: return 'connected';
    case 2: return 'connecting';
    case 3: return 'disconnecting';
    case 99: return 'uninitialized';
    default: return 'unknown';
  }
} 