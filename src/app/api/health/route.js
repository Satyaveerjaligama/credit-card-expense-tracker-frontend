import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Credit Card Expense Tracker API',
    version: '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    security: {
      fieldEncryption: 'AES-256-GCM',
      auth: 'JWT & bcrypt-12',
    },
  });
}
