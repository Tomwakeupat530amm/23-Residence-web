import { prisma } from '../src/lib/prisma';
import bcrypt from 'bcryptjs';

async function main() {
  console.log('Seeding data...');

  // Create Admin User
  const passwordHash = await bcrypt.hash('admin@123', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@23residence.com' },
    update: {},
    create: {
      email: 'admin@23residence.com',
      passwordHash,
      name: 'Super Admin',
      role: 'ADMIN',
    },
  });
  console.log('Admin user created:', admin.email);

  // Create Properties (Locations)
  const p1 = await prisma.property.upsert({
    where: { slug: 'dao-tan' },
    update: {},
    create: {
      slug: 'dao-tan',
      name: 'Đào Tấn',
      address: 'Phố Đào Tấn, Ba Đình, Hà Nội',
      description: 'Nằm tại trung tâm Ba Đình sầm uất.',
    }
  });

  const p2 = await prisma.property.upsert({
    where: { slug: 'thuy-khue' },
    update: {},
    create: {
      slug: 'thuy-khue',
      name: 'Thụy Khuê',
      address: 'Đường Thụy Khuê, Tây Hồ, Hà Nội',
      description: 'Gần Hồ Tây lộng gió.',
    }
  });

  const p3 = await prisma.property.upsert({
    where: { slug: 'doi-can' },
    update: {},
    create: {
      slug: 'doi-can',
      name: 'Đội Cấn',
      address: 'Phố Đội Cấn, Ba Đình, Hà Nội',
      description: 'Khu vực yên tĩnh, thuận tiện đi lại.',
    }
  });

  // Create Rooms
  await prisma.room.create({
    data: {
      propertyId: p1.id,
      name: 'Phòng 101 Đào Tấn',
      description: 'Phòng studio đầy đủ tiện nghi.',
      price: 600000,
      capacity: 2,
      images: ['/rooms/room-1.jpg'],
    }
  });
  
  await prisma.room.create({
    data: {
      propertyId: p2.id,
      name: 'Phòng 201 Thụy Khuê',
      description: 'Phòng có view ban công.',
      price: 800000,
      capacity: 3,
      images: ['/rooms/room-2.jpg'],
    }
  });

  await prisma.room.create({
    data: {
      propertyId: p3.id,
      name: 'Phòng 301 Đội Cấn',
      description: 'Phòng giá rẻ gọn gàng.',
      price: 500000,
      capacity: 2,
      images: ['/rooms/room-3.jpg'],
    }
  });

  console.log('Seeding completed!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
