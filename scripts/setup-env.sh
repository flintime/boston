#!/bin/bash

echo "Setting up environment for RAG system..."

# Check if .env file exists
if [ ! -f ".env" ]; then
  echo "Creating .env file..."
  touch .env
else
  echo ".env file already exists."
fi

# Check if OPENAI_API_KEY is in .env file
if grep -q "OPENAI_API_KEY" .env; then
  echo "OPENAI_API_KEY already exists in .env file."
else
  echo ""
  echo "OPENAI_API_KEY is not set in .env file."
  echo "Please enter your OpenAI API key (it will be saved to .env):"
  read -r OPENAI_API_KEY
  echo "OPENAI_API_KEY=${OPENAI_API_KEY}" >> .env
  echo "Added OPENAI_API_KEY to .env file."
fi

# Check if Pinecone is configured
if grep -q "PINECONE_API_KEY" .env && grep -q "PINECONE_INDEX" .env; then
  echo "Pinecone configuration already exists in .env file."
else
  echo ""
  echo "Pinecone configuration is not complete in .env file."
  
  # Check for PINECONE_API_KEY
  if ! grep -q "PINECONE_API_KEY" .env; then
    echo "Please enter your Pinecone API key (it will be saved to .env):"
    read -r PINECONE_API_KEY
    echo "PINECONE_API_KEY=${PINECONE_API_KEY}" >> .env
    echo "Added PINECONE_API_KEY to .env file."
  else
    echo "PINECONE_API_KEY already exists in .env file."
  fi
  
  # Check for PINECONE_INDEX
  if ! grep -q "PINECONE_INDEX" .env; then
    echo "Please enter your Pinecone index name (it will be saved to .env):"
    read -r PINECONE_INDEX
    echo "PINECONE_INDEX=${PINECONE_INDEX}" >> .env
    echo "Added PINECONE_INDEX to .env file."
  else
    echo "PINECONE_INDEX already exists in .env file."
  fi
fi

# Check if USE_PINECONE_RAG is in .env file
if grep -q "USE_PINECONE_RAG" .env; then
  echo "USE_PINECONE_RAG setting already exists in .env file."
else
  echo ""
  echo "Do you want to use Pinecone for RAG? (y/n)"
  read -r USE_PINECONE
  if [[ $USE_PINECONE == "y" || $USE_PINECONE == "Y" ]]; then
    echo "USE_PINECONE_RAG=true" >> .env
    echo "Added USE_PINECONE_RAG=true to .env file."
  else
    echo "USE_PINECONE_RAG=false" >> .env
    echo "Added USE_PINECONE_RAG=false to .env file."
  fi
fi

echo ""
echo "Environment setup complete!"
echo ""
echo "Next steps:"
echo "1. Run 'npm run install:rag' to install dependencies"
echo "2. Run 'npm run rag:pinecone:init' to initialize Pinecone vector stores"
echo "   or 'npm run rag:init' to use in-memory storage"
echo "3. Run 'npm run rag:test' to test the RAG system"
echo "" 