import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  // 3 áreas
  await prisma.area.createMany({
    data: [
      { nombre: 'Soporte', responsable: 'Ana', contacto: 'ana@empresa.com' },
      { nombre: 'Logística', responsable: 'Luis', contacto: 'luis@empresa.com' },
      { nombre: 'Mantenimiento', responsable: 'Carlos', contacto: 'carlos@empresa.com' },
    ],
  });

  // Orden de prueba
  const orden = await prisma.orden.create({
    data: {
      titulo: 'Falla en servidor',
      descripcion: 'API no responde',
      creador: 'jefe'
    }
  });

  await prisma.historial.create({
    data: {
      ordenId: orden.id,
      evento: 'CREACION',
      estado_global: 'NUEVA',
      actor: 'jefe'
    }
  });

  await prisma.ordenArea.createMany({
    data: [
      { ordenId: orden.id, areaId: 1, estado_parcial: 'ASIGNADA' },
      { ordenId: orden.id, areaId: 2, estado_parcial: 'NUEVA' }
    ]
  });

  console.log('Seed completado: 3 áreas, 1 orden multiárea');
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());