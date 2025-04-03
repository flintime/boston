import { NextRequest, NextResponse } from 'next/server';
import { MongoClient } from 'mongodb';

export async function GET(request: NextRequest) {
  const MONGODB_URI = process.env.MONGODB_URI || '';
  if (!MONGODB_URI) {
    return NextResponse.json({ error: 'MONGODB_URI not configured' }, { status: 500 });
  }

  let client: MongoClient | null = null;
  
  try {
    console.log('Connecting directly to MongoDB for testing...');
    client = new MongoClient(MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 10000
    });
    
    await client.connect();
    console.log('Test connection successful');
    
    // Determine which database to use (extract from connection string or use default)
    let dbName = 'admin'; // Default fallback
    try {
      const uri = new URL(MONGODB_URI.replace('mongodb://', 'http://').replace('mongodb+srv://', 'http://'));
      const pathParts = uri.pathname.split('/');
      if (pathParts.length > 1 && pathParts[1]) {
        dbName = pathParts[1];
      }
    } catch (e) {
      console.log('Could not parse database name from URI, using default "admin"');
    }
    
    console.log(`Using database: ${dbName}`);
    const db = client.db(dbName);
    
    // List all collections
    console.log('Listing collections...');
    const collections = await db.listCollections().toArray();
    const collectionNames = collections.map(c => c.name);
    console.log('Collections:', collectionNames);
    
    // Check if users collection exists
    const hasUsersCollection = collectionNames.includes('users');
    
    // Try to count users if collection exists
    let userCount = 0;
    let sampleUser = null;
    
    if (hasUsersCollection) {
      console.log('Counting users...');
      userCount = await db.collection('users').countDocuments({});
      console.log(`Found ${userCount} users`);
      
      if (userCount > 0) {
        console.log('Getting sample user...');
        sampleUser = await db.collection('users').findOne(
          {}, 
          { projection: { email: 1, name: 1, _id: 1, created_at: 1 } }
        );
      }
    }
    
    return NextResponse.json({
      success: true,
      connection: "successful",
      database: dbName,
      collections: collectionNames,
      usersCollection: {
        exists: hasUsersCollection,
        count: userCount,
        sampleUser: sampleUser ? {
          id: sampleUser._id.toString(),
          email: sampleUser.email,
          name: sampleUser.name,
          created_at: sampleUser.created_at
        } : null
      }
    });
  } catch (error: any) {
    console.error('MongoDB test error:', error);
    return NextResponse.json({
      success: false,
      error: error.message,
      stack: error.stack?.split('\n')[0],
      code: error.code,
      name: error.name
    }, { status: 500 });
  } finally {
    if (client) {
      await client.close();
      console.log('Test connection closed');
    }
  }
} 