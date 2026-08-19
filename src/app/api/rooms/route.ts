import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const locationId = searchParams.get('locationId');
    const capacity = searchParams.get('capacity');

    // Build the query where clause based on provided filters
    const whereClause: any = {};
    if (locationId) {
      whereClause.property = { slug: locationId };
    }
    if (capacity) {
      whereClause.capacity = {
        gte: parseInt(capacity, 10),
      };
    }

    const rooms = await prisma.room.findMany({
      where: whereClause,
      include: {
        property: true,
      },
      orderBy: {
        price: 'asc',
      },
    });

    return NextResponse.json({ success: true, data: rooms });
  } catch (error) {
    console.error('Error fetching rooms:', error);
    return NextResponse.json(
      { success: false, message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
