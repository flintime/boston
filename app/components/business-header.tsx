'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { LogOut, MessageCircle } from 'lucide-react';
import { businessAuth } from '@/lib/businessAuth';
import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import useMobileDetect from '../../hooks/useMobileDetect';

export default function BusinessHeader() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState('');
  const { isMobile } = useMobileDetect();

  useEffect(() => {
    const loadBusinessName = async () => {
      try {
        const user = await businessAuth.getCurrentUser();
        if (user && user.business_name) {
          setBusinessName(user.business_name);
        }
      } catch (error) {
        console.error('Error loading business name:', error);
      }
    };

    loadBusinessName();
  }, []);

  const handleSignOut = async () => {
    await businessAuth.signout();
    router.push('/business/signin');
  };

  return (
    <nav className="bg-white shadow-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 justify-between">
          <div className="flex">
            <Link href="/" className="flex shrink-0 items-center">
              <Image
                src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/IconOnly_Transparent_NoBuffer%20(1)-qipSsiq4ftcvpww0P3lSnzRPc4YOtH.png"
                alt="Flintime"
                width={40}
                height={40}
              />
              <span className="ml-2 text-xl font-semibold text-gray-900">Flintime Business</span>
            </Link>
          </div>
          <div className="sm:ml-6 sm:flex sm:items-center sm:space-x-4">
            <p className="text-sm text-gray-500">{businessName}</p>
            
            {/* Chat Button */}
            <Link href="/business/chat" passHref>
              <Button
                variant="ghost"
                size="sm"
                className="text-gray-500 hover:text-gray-700 relative"
              >
                <MessageCircle className="h-5 w-5" />
                <span className="ml-2 hidden sm:inline">Messages</span>
              </Button>
            </Link>
            
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              className="text-gray-500 hover:text-gray-700"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </Button>
          </div>
        </div>
      </div>
    </nav>
  );
} 