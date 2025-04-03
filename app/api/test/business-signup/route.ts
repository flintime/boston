import { NextResponse } from 'next/server';

/**
 * TEST ENDPOINT - ONLY AVAILABLE IN DEVELOPMENT MODE
 * Simulates the business signup process without going through Stripe payment
 * This allows testing the account creation part of the flow in isolation
 */
export async function POST(request: Request) {
  // Security check - only allow in development mode
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json(
      { error: 'This endpoint is only available in development mode' },
      { status: 403 }
    );
  }

  try {
    // Extract business data from request
    const requestData = await request.json();
    
    // Log the request for debugging
    console.log('Test business signup request received', {
      ...requestData,
      password: requestData.password ? '[REDACTED]' : '[MISSING]'
    });

    // Add mock payment data
    const businessDataWithPayment = {
      ...requestData,
      payment: {
        session_id: 'test_session',
        status: 'active',
        subscription_id: 'test_subscription',
        customer_id: 'test_customer',
      }
    };

    // Call the actual signup API
    const signupResponse = await fetch(new URL('/api/business/auth/signup', request.url).toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(businessDataWithPayment),
    });

    // Get the response data
    const responseData = await signupResponse.json();
    
    // Return detailed information about the signup attempt
    return NextResponse.json({
      success: signupResponse.ok,
      status: signupResponse.status,
      response: responseData,
      message: 'Test account creation process completed',
      debug: {
        timestamp: new Date().toISOString(),
        requestData: {
          ...requestData,
          password: '[REDACTED]'
        }
      }
    }, 
    { status: signupResponse.status });
  } catch (error: any) {
    console.error('Test business signup error:', error);
    return NextResponse.json(
      { 
        error: error.message || 'Test failed',
        debug: {
          timestamp: new Date().toISOString(),
          errorStack: error.stack
        }
      },
      { status: 500 }
    );
  }
} 