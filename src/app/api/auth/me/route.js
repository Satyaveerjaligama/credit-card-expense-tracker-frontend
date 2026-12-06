import { NextResponse } from 'next/server';
import { authenticateRequest, formatUserResponse, handleApiError } from '@/lib/server/auth';

export async function GET(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    return NextResponse.json({
      success: true,
      user: formatUserResponse(user, true),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
