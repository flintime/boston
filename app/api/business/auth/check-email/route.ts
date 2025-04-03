import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Check if the business with this email already exists
    const existingBusiness = await prisma.business.findUnique({
      where: { email },
      select: { id: true }
    });

    return NextResponse.json({ 
      exists: !!existingBusiness,
      // Don't return any sensitive data, just whether it exists
    });
  } catch (error) {
    console.error('Error checking business email:', error);
    return NextResponse.json(
      { error: 'Failed to check email availability' },
      { status: 500 }
    );
  }
} 