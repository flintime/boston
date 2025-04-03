import { NextResponse } from 'next/server';
import { dbConnect } from '@/app/lib/db';
import mongoose from 'mongoose';
import { IBusiness } from '@/models/business.model';

// This endpoint is only available in development mode
export async function POST(req: Request) {
  if (process.env.NODE_ENV === 'production') {
    return new NextResponse('Test endpoint not available in production', { status: 403 });
  }

  try {
    const { email } = await req.json();

    if (!email) {
      return new NextResponse('Email is required', { status: 400 });
    }

    await dbConnect();
    const Business = mongoose.model<IBusiness>('Business');

    // Simulate a successful subscription
    const updatedBusiness = await Business.findOneAndUpdate(
      { email },
      {
        $set: {
          stripe_customer_id: 'cus_test_' + Date.now(),
          stripe_subscription_id: 'sub_test_' + Date.now(),
          subscription_status: 'active',
          subscription_start: new Date(),
          subscription_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days from now
          visible: true
        }
      },
      { new: true }
    );

    if (!updatedBusiness) {
      return new NextResponse('Business not found', { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Test subscription activated',
      business: {
        email: updatedBusiness.email,
        subscription_status: updatedBusiness.subscription_status,
        subscription_end: updatedBusiness.subscription_end,
        visible: updatedBusiness.visible
      }
    });
  } catch (error) {
    console.error('Error in test subscription endpoint:', error);
    return new NextResponse('Test subscription failed', { status: 500 });
  }
} 