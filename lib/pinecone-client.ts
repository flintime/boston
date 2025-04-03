import { Pinecone } from '@pinecone-database/pinecone';
import { OpenAI } from 'openai';
import { localVectorStore, VectorMetadata } from '../app/lib/local-vector-store';

// Initialize OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Initialize Pinecone
const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY!
});

const pineconeIndex = pinecone.index(process.env.PINECONE_INDEX!);

// Function to generate embedding using OpenAI
export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text.slice(0, 8191),
      encoding_format: "float"
    });
    return response.data[0].embedding;
  } catch (error) {
    console.error('Error generating embedding:', error);
    throw error;
  }
}

// Function to upsert vector to local vector store
export async function upsertToPinecone(id: string, values: number[], metadata: Record<string, any>): Promise<boolean> {
  try {
    // Ensure the metadata has the required fields for VectorMetadata
    const vectorMetadata: VectorMetadata = {
      businessId: metadata.businessId || '',
      type: metadata.type || 'business',
      source: metadata.source || 'api',
      content: metadata.content || '',
      ...metadata
    };
    
    // Adapt to use local vector store
    await localVectorStore.upsert([{
      id,
      values: values,
      metadata: vectorMetadata
    }]);
    console.log(`Vector ${id} upserted to local vector store`);
    return true;
  } catch (error) {
    console.error('Error upserting to local vector store:', error);
    return false;
  }
}

// Function to delete vector from local vector store
export async function deleteFromPinecone(id: string): Promise<boolean> {
  try {
    // Adapt to use local vector store
    await localVectorStore.deleteOne(id);
    console.log(`Vector ${id} deleted from local vector store`);
    return true;
  } catch (error) {
    console.error('Error deleting from local vector store:', error);
    return false;
  }
} 