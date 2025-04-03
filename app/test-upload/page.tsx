'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

export default function TestUploadPage() {
  const [testResult, setTestResult] = useState<any>(null);
  const [uploadResult, setUploadResult] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const testConnection = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('/api/test-upload');
      const data = await response.json();
      setTestResult(data);
      console.log('Test result:', data);
    } catch (error) {
      console.error('Test error:', error);
      setTestResult({ success: false, error: error instanceof Error ? error.message : 'Unknown error' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      const formData = new FormData();
      formData.append('image', file);

      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJ0ZXN0LXVzZXIiLCJ0eXBlIjoidXNlciJ9.JqKqXa1eqMZZW6y0bJHZvXw3QR6zGBh0oZQ9kZB9Cl4'
        },
        body: formData
      });

      const data = await response.json();
      setUploadResult(data);
      console.log('Upload result:', data);
    } catch (error) {
      console.error('Upload error:', error);
      setUploadResult({ success: false, error: error instanceof Error ? error.message : 'Unknown error' });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="container mx-auto p-4 space-y-8">
      <h1 className="text-2xl font-bold mb-4">Upload Test Page</h1>

      {/* Test Connection Section */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Test Connection</h2>
        <Button 
          onClick={testConnection} 
          disabled={isLoading}
        >
          {isLoading ? 'Testing...' : 'Test DO Spaces Connection'}
        </Button>

        {testResult && (
          <div className="mt-4 p-4 bg-gray-100 rounded">
            <pre className="whitespace-pre-wrap">
              {JSON.stringify(testResult, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* File Upload Section */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Test File Upload</h2>
        <div className="space-y-2">
          <input
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            disabled={isUploading}
            className="block w-full text-sm text-gray-500
              file:mr-4 file:py-2 file:px-4
              file:rounded-full file:border-0
              file:text-sm file:font-semibold
              file:bg-violet-50 file:text-violet-700
              hover:file:bg-violet-100"
          />
          {isUploading && <p>Uploading...</p>}
        </div>

        {uploadResult && (
          <div className="mt-4 p-4 bg-gray-100 rounded">
            <pre className="whitespace-pre-wrap">
              {JSON.stringify(uploadResult, null, 2)}
            </pre>
            {uploadResult.url && (
              <div className="mt-4">
                <p className="font-semibold">Uploaded Image:</p>
                <img 
                  src={uploadResult.url} 
                  alt="Uploaded file" 
                  className="mt-2 max-w-md rounded shadow-lg"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
} 