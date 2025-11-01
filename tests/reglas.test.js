const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// === HELPERS (copiados del backend) ===
async function recalcularEstadoGlobal(ordenId) {
  const ordenAreas = await prisma.ordenArea.findMany({
    where: { ordenId },
    select: { estado_parcial: true }
  });

  const estados = ordenAreas.map(oa => oa.estado_parcial);
  let nuevoEstado = 'NUEVA';

  if (estados.every(e => e === 'COMPLETADA')) {
    nuevoEstado = 'COMPLETADA';
  } else if (estados.includes('VENCIDA') || estados.includes('CERRADA_SIN_SOLUCION')) {
    nuevoEstado = 'PENDIENTE';
  } else if (estados.some(e => ['EN_PROGRESO', 'PENDIENTE'].includes(e))) {
    nuevoEstado = 'EN_PROGRESO';
  }

  await prisma.orden.update({
    where: { id: ordenId },
    data: { estado_global: nuevoEstado }
  });
}

async function registrarEvento(ordenId, evento, detalle = '', actor = 'Test') {
  const orden = await prisma.orden.findUnique({ where: { id: ordenId } });
  if (!orden) return;
  await prisma.historial.create({
    data: {
      ordenId,
      evento,
      detalle,
      estado_global: orden.estado_global,
      actor
    }
  });
}

// === PRUEBAS ===
describe('Reglas de Estado Global (E9)', () => {
  let area1, area2;

  beforeAll(async () => {
    // LIMPIAR TODO
    await prisma.historial.deleteMany();
    await prisma.ordenArea.deleteMany();
    await prisma.orden.deleteMany();
    await prisma.area.deleteMany();

    // CREAR ÁREAS CON create() → DEVUELVE ID
    area1 = await prisma.area.create({
      data: { nombre: 'Soporte Test', responsable: 'Ana', contacto: 'ana@test.com' }
    });
    area2 = await prisma.area.create({
      data: { nombre: 'Logística Test', responsable: 'Luis', contacto: 'luis@test.com' }
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  test('Caso 1: COMPLETADA + EN_PROGRESO → global EN_PROGRESO', async () => {
    const orden = await prisma.orden.create({
      data: { titulo: 'Test Caso 1', descripcion: 'Prueba', creador: 'test' }
    });

    await prisma.ordenArea.createMany({
      data: [
        { ordenId: orden.id, areaId: area1.id, estado_parcial: 'COMPLETADA' },
        { ordenId: orden.id, areaId: area2.id, estado_parcial: 'EN_PROGRESO' }
      ]
    });

    await recalcularEstadoGlobal(orden.id);
    const updated = await prisma.orden.findUnique({ where: { id: orden.id } });

    expect(updated.estado_global).toBe('EN_PROGRESO');
  });

  test('Caso 2: VENCIDA → global PENDIENTE', async () => {
    const orden = await prisma.orden.create({
      data: { titulo: 'Test Caso 2', descripcion: 'Timeout', creador: 'test' }
    });

    const oa = await prisma.ordenArea.create({
      data: {
        ordenId: orden.id,
        areaId: area1.id,
        estado_parcial: 'EN_PROGRESO',
        seg_acumulados: 50
      }
    });

    // Simular SLA superado
    await prisma.ordenArea.update({
      where: { id: oa.id },
      data: { estado_parcial: 'VENCIDA', seg_acumulados: 70 }
    });

    await registrarEvento(orden.id, 'TIMEOUT', 'SLA superado');
    await recalcularEstadoGlobal(orden.id);

    const updatedOA = await prisma.ordenArea.findUnique({ where: { id: oa.id } });
    const updatedOrden = await prisma.orden.findUnique({ where: { id: orden.id } });

    expect(updatedOA.estado_parcial).toBe('VENCIDA');
    expect(updatedOrden.estado_global).toBe('PENDIENTE');
  });

  test('Caso 3: Todas COMPLETADA → global COMPLETADA', async () => {
    const orden = await prisma.orden.create({
      data: { titulo: 'Test Caso 3', descripcion: 'Final', creador: 'test' }
    });

    await prisma.ordenArea.createMany({
      data: [
        { ordenId: orden.id, areaId: area1.id, estado_parcial: 'COMPLETADA' },
        { ordenId: orden.id, areaId: area2.id, estado_parcial: 'COMPLETADA' }
      ]
    });

    await recalcularEstadoGlobal(orden.id);
    const updated = await prisma.orden.findUnique({ where: { id: orden.id } });

    expect(updated.estado_global).toBe('COMPLETADA');
  });
});