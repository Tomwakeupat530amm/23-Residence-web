import { prisma } from '@/lib/prisma';
import CalendarGrid from './CalendarGrid';
import { addDays, startOfDay } from 'date-fns';

export default async function CalendarPage() {
  const startDate = startOfDay(new Date());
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

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Lịch phòng (15 Ngày)</h1>
      </div>
      
      {/* Client Component */}
      <CalendarGrid properties={properties} startDate={startDate} />
    </div>
  );
}
