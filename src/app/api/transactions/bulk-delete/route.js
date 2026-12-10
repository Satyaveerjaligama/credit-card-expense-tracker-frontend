import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import {
  authenticateRequest,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import {
  MAX_BULK_DELETE_ITEMS,
  isValidObjectId,
} from '@/lib/server/validation';

export async function POST(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const { ids } = body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { success: false, message: 'A non-empty array of transaction IDs is required' },
        { status: 400 }
      );
    }

    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length > MAX_BULK_DELETE_ITEMS) {
      return NextResponse.json(
        {
          success: false,
          message: `Bulk delete is limited to at most ${MAX_BULK_DELETE_ITEMS} transactions per request`,
        },
        { status: 400 }
      );
    }

    if (uniqueIds.some((id) => !isValidObjectId(id))) {
      return NextResponse.json(
        { success: false, message: 'One or more transaction identifiers are invalid' },
        { status: 400 }
      );
    }

    const result = await Transaction.deleteMany({
      _id: { $in: uniqueIds },
      user: user._id,
    });

    if (result.deletedCount === 0) {
      return NextResponse.json(
        { success: false, message: 'No matching transactions found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Successfully deleted ${result.deletedCount} transaction${result.deletedCount === 1 ? '' : 's'}`,
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
