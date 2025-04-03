import React from 'react';

export default function TestSubscriptionPage() {
  return (
    <div className="max-w-md mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">
        Test Subscription Activation
      </h1>

      <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4 mb-6">
        <p className="text-yellow-800 text-sm">
          ⚠️ This page is only available in development mode for testing purposes.
        </p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const formData = new FormData(e.currentTarget);
          const email = formData.get('email');

          try {
            const response = await fetch('/api/test/subscription', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ email }),
            });

            const data = await response.json();
            
            if (response.ok) {
              alert('Subscription activated successfully!\n\n' + JSON.stringify(data.business, null, 2));
            } else {
              alert('Error: ' + data.message);
            }
          } catch (error) {
            console.error('Error:', error);
            alert('Failed to activate subscription');
          }
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
            Business Email
          </label>
          <input
            type="email"
            name="email"
            id="email"
            required
            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
            placeholder="Enter business email"
          />
        </div>

        <button
          type="submit"
          className="w-full bg-indigo-600 text-white py-2 px-4 rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
        >
          Activate Test Subscription
        </button>
      </form>

      <div className="mt-6 text-sm text-gray-500">
        <p>This will:</p>
        <ul className="list-disc list-inside mt-2 space-y-1">
          <li>Create a test customer ID</li>
          <li>Create a test subscription ID</li>
          <li>Set subscription status to active</li>
          <li>Set business visibility to true</li>
          <li>Set subscription end date to 30 days from now</li>
        </ul>
      </div>
    </div>
  );
} 