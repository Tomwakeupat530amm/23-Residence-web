import { prisma } from '@/lib/prisma';
import CalendarGrid from './CalendarGrid';
import { addDays, startOfDay, subDays } from 'date-fns';
import Link from 'next/link';
import { format } from 'date-fns';

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const resolvedParams = await searchParams;
  const startParam = resolvedParams.start;
  const startDateStr = Array.isArray(startParam) ? startParam[0] : startParam;
  let startDate = startOfDay(new Date());

  if (startDateStr) {
    const parsed = new Date(startDateStr);
    if (!isNaN(parsed.getTime())) {
      startDate = startOfDay(parsed);
    }
  }
  
  const endDate = addDays(startDate, 15);

  const properties = await prisma.property.findMany({
    include: {
      rooms: {
        include: {
          bookings: {
            where: {
              status: { notIn: ['CANCELLED', 'NO_SHOW'] },
              checkIn: { lt: endDate },
              checkOut: { gt: startDate }
            },
            include: { guest: true }
          }
        }
      }
    }
  });

  const prevDate = format(subDays(startDate, 7), 'yyyy-MM-dd');
  const nextDate = format(addDays(startDate, 7), 'yyyy-MM-dd');
  const todayDate = format(new Date(), 'yyyy-MM-dd');

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Lịch phòng (15 Ngày)</h1>
        
        <div className="flex gap-2">
          <Link href={`/admin/calendar?start=${todayDate}`} className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 text-gray-700 font-medium">
            Hôm nay
          </Link>
          <div className="flex rounded border border-gray-300 overflow-hidden">
            <Link href={`/admin/calendar?start=${prevDate}`} className="px-3 py-1.5 bg-white hover:bg-gray-50 text-gray-700 border-r border-gray-300 font-bold">
              &lt;
            </Link>
            <Link href={`/admin/calendar?start=${nextDate}`} className="px-3 py-1.5 bg-white hover:bg-gray-50 text-gray-700 font-bold">
              &gt;
            </Link>
          </div>
        </div>
      </div>
      
      {/* Client Component */}
      <CalendarGrid properties={properties} startDate={startDate} />
    </div>
  );
}
