import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@barberiaejemplo.com';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminPassword) {
    throw new Error('Define SEED_ADMIN_PASSWORD en el entorno antes de ejecutar el seed.');
  }

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (existingAdmin) {
    console.log('Seed data already exists, skipping...');
    return;
  }

  const passwordHash = await bcrypt.hash(adminPassword, 10);

  const company = await prisma.company.create({
    data: {
      name: 'Barbería Ejemplo',
      slug: 'barberia-ejemplo',
      email: 'contacto@barberiaejemplo.com',
      phone: '+52 555 123 4567',
      address: 'Av. Principal 123, Centro',
      modules: {
        create: [
          { moduleKey: 'appointments', enabled: true },
          { moduleKey: 'inventory', enabled: true },
          { moduleKey: 'sales', enabled: true },
          { moduleKey: 'clients', enabled: true },
          { moduleKey: 'reports', enabled: true },
        ],
      },
    },
  });

  const adminUser = await prisma.user.create({
    data: {
      companyId: company.id,
      email: adminEmail,
      passwordHash,
      name: 'Admin Principal',
      role: 'super_admin',
      phone: '+52 555 987 6543',
    },
  });

  const branchCentro = await prisma.branch.create({
    data: {
      companyId: company.id,
      name: 'Sucursal Centro',
      address: 'Av. Principal 123, Centro',
      phone: '+52 555 111 2233',
      email: 'centro@barberiaejemplo.com',
      schedule: JSON.stringify({
        monday: { start: '09:00', end: '19:00' },
        tuesday: { start: '09:00', end: '19:00' },
        wednesday: { start: '09:00', end: '19:00' },
        thursday: { start: '09:00', end: '19:00' },
        friday: { start: '09:00', end: '20:00' },
        saturday: { start: '10:00', end: '18:00' },
        sunday: { start: '10:00', end: '15:00' },
      }),
    },
  });

  const branchNorte = await prisma.branch.create({
    data: {
      companyId: company.id,
      name: 'Sucursal Norte',
      address: 'Calle Norte 456, Colonia del Valle',
      phone: '+52 555 444 5566',
      email: 'norte@barberiaejemplo.com',
      schedule: JSON.stringify({
        monday: { start: '10:00', end: '20:00' },
        tuesday: { start: '10:00', end: '20:00' },
        wednesday: { start: '10:00', end: '20:00' },
        thursday: { start: '10:00', end: '20:00' },
        friday: { start: '10:00', end: '21:00' },
        saturday: { start: '10:00', end: '18:00' },
        sunday: { start: '11:00', end: '16:00' },
      }),
    },
  });

  const prof1User = await prisma.user.create({
    data: {
      companyId: company.id,
      email: 'carlos@barberiaejemplo.com',
      passwordHash,
      name: 'Carlos Pérez',
      role: 'profesional',
      phone: '+52 555 777 8899',
    },
  });

  const prof2User = await prisma.user.create({
    data: {
      companyId: company.id,
      email: 'miguel@barberiaejemplo.com',
      passwordHash,
      name: 'Miguel Rodríguez',
      role: 'profesional',
      phone: '+52 555 222 3344',
    },
  });

  await prisma.userBranch.createMany({
    data: [
      { userId: prof1User.id, branchId: branchCentro.id },
      { userId: prof2User.id, branchId: branchNorte.id },
    ],
  });

  const prof1 = await prisma.professional.create({
    data: {
      branchId: branchCentro.id,
      userId: prof1User.id,
      name: 'Carlos Pérez',
      email: 'carlos@barberiaejemplo.com',
      phone: '+52 555 777 8899',
      commissionType: 'percentage',
      commissionValue: 30,
      schedule: JSON.stringify({
        monday: { start: '09:00', end: '18:00' },
        tuesday: { start: '09:00', end: '18:00' },
        wednesday: { start: '09:00', end: '18:00' },
        thursday: { start: '09:00', end: '18:00' },
        friday: { start: '09:00', end: '19:00' },
        saturday: { start: '10:00', end: '17:00' },
        sunday: { start: '10:00', end: '14:00' },
      }),
    },
  });

  const prof2 = await prisma.professional.create({
    data: {
      branchId: branchNorte.id,
      userId: prof2User.id,
      name: 'Miguel Rodríguez',
      email: 'miguel@barberiaejemplo.com',
      phone: '+52 555 222 3344',
      commissionType: 'percentage',
      commissionValue: 25,
      schedule: JSON.stringify({
        monday: { start: '10:00', end: '19:00' },
        tuesday: { start: '10:00', end: '19:00' },
        wednesday: { start: '10:00', end: '19:00' },
        thursday: { start: '10:00', end: '19:00' },
        friday: { start: '10:00', end: '20:00' },
        saturday: { start: '10:00', end: '17:00' },
        sunday: { start: '11:00', end: '15:00' },
      }),
    },
  });

  await prisma.professionalBlock.createMany({
    data: [
      { professionalId: prof1.id, dayOfWeek: 1, startTime: '13:00', endTime: '14:00' },
      { professionalId: prof1.id, dayOfWeek: 2, startTime: '13:00', endTime: '14:00' },
      { professionalId: prof1.id, dayOfWeek: 3, startTime: '13:00', endTime: '14:00' },
      { professionalId: prof1.id, dayOfWeek: 4, startTime: '13:00', endTime: '14:00' },
      { professionalId: prof1.id, dayOfWeek: 5, startTime: '13:00', endTime: '14:00' },
      { professionalId: prof2.id, dayOfWeek: 1, startTime: '14:00', endTime: '15:00' },
      { professionalId: prof2.id, dayOfWeek: 2, startTime: '14:00', endTime: '15:00' },
      { professionalId: prof2.id, dayOfWeek: 3, startTime: '14:00', endTime: '15:00' },
      { professionalId: prof2.id, dayOfWeek: 4, startTime: '14:00', endTime: '15:00' },
      { professionalId: prof2.id, dayOfWeek: 5, startTime: '14:00', endTime: '15:00' },
    ],
  });

  const services = await Promise.all([
    prisma.service.create({
      data: {
        companyId: company.id,
        name: 'Corte de Cabello',
        description: 'Corte de cabello para caballero',
        duration: 30,
        price: 150,
        commissionType: 'percentage',
        commissionValue: 30,
      },
    }),
    prisma.service.create({
      data: {
        companyId: company.id,
        name: 'Corte y Barba',
        description: 'Corte de cabello + arreglo de barba',
        duration: 45,
        price: 250,
        commissionType: 'percentage',
        commissionValue: 30,
      },
    }),
    prisma.service.create({
      data: {
        companyId: company.id,
        name: 'Barba Completa',
        description: 'Arreglo completo de barba',
        duration: 20,
        price: 120,
        commissionType: 'percentage',
        commissionValue: 30,
      },
    }),
    prisma.service.create({
      data: {
        companyId: company.id,
        name: 'Corte Infantil',
        description: 'Corte de cabello para niños',
        duration: 25,
        price: 100,
        commissionType: 'percentage',
        commissionValue: 30,
      },
    }),
  ]);

  await prisma.branchService.createMany({
    data: services.flatMap((s) => [
      { branchId: branchCentro.id, serviceId: s.id, isActive: true },
      { branchId: branchNorte.id, serviceId: s.id, isActive: true },
    ]),
  });

  await prisma.product.createMany({
    data: [
      {
        companyId: company.id,
        name: 'Cera para Cabello',
        description: 'Cera modeladora profesional 100g',
        sku: 'PROD-001',
        salePrice: 180,
        costPrice: 90,
        stock: 50,
        stockMin: 10,
        unit: 'unidad',
        commissionType: 'percentage',
        commissionValue: 10,
      },
      {
        companyId: company.id,
        name: 'Aceite para Barba',
        description: 'Aceite hidratante para barba 50ml',
        sku: 'PROD-002',
        salePrice: 220,
        costPrice: 110,
        stock: 30,
        stockMin: 5,
        unit: 'unidad',
        commissionType: 'percentage',
        commissionValue: 10,
      },
      {
        companyId: company.id,
        name: 'Shampoo Profesional',
        description: 'Shampoo profesional 500ml',
        sku: 'PROD-003',
        salePrice: 280,
        costPrice: 140,
        stock: 20,
        stockMin: 5,
        unit: 'unidad',
        commissionType: 'percentage',
        commissionValue: 10,
      },
    ],
  });

  await prisma.client.createMany({
    data: [
      { companyId: company.id, name: 'Juan López', email: 'juan@example.com', phone: '+52 555 333 4455' },
      { companyId: company.id, name: 'Pedro García', email: 'pedro@example.com', phone: '+52 555 666 7788' },
      { companyId: company.id, name: 'Ana Martínez', email: 'ana@example.com', phone: '+52 555 999 0011' },
    ],
  });

  await prisma.provider.createMany({
    data: [
      {
        companyId: company.id,
        name: 'Distribuidora Beauty Supply',
        email: 'ventas@beautysupply.com',
        phone: '+52 555 111 2222',
        address: 'Av. Industrias 789',
      },
      {
        companyId: company.id,
        name: 'Proveedora Capilar S.A.',
        email: 'info@proveedoracapilar.com',
        phone: '+52 555 333 4444',
        address: 'Calle Comercio 456',
      },
    ],
  });

  console.log('Seed completed successfully!');
  console.log(`  Company: ${company.name} (${company.slug})`);
  console.log(`  Branches: ${branchCentro.name}, ${branchNorte.name}`);
  console.log(`  Services: ${services.length} created`);
  console.log(`  Professionals: ${[prof1.name, prof2.name].join(', ')}`);
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
