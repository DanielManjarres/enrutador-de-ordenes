require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const N_SEG = parseInt(process.env.N_SEG) || 10;
const SLA_SEG = parseInt(process.env.SLA_SEG) || 60;
const ESTADO_TIMEOUT = process.env.ESTADO_TIMEOUT || 'VENCIDA';

console.log(`Tick iniciado: +${N_SEG}s, SLA ${SLA_SEG}s → ${ESTADO_TIMEOUT}`);

setInterval(async () => {
  try {
    const areas = await prisma.ordenArea.findMany({
      where: { estado_parcial: { in: ['EN_PROGRESO', 'PENDIENTE'] } }
    });

    for (const oa of areas) {
      const nuevosSeg = oa.seg_acumulados + N_SEG;
      let cambio = false;

      if (nuevosSeg >= SLA_SEG && oa.estado_parcial === 'EN_PROGRESO') {
        await prisma.ordenArea.update({
          where: { id: oa.id },
          data: { estado_parcial: ESTADO_TIMEOUT, seg_acumulados: nuevosSeg }
        });
        cambio = true;
        await registrarEvento(oa.ordenId, 'TIMEOUT', `SLA superado: ${nuevosSeg}s`);
      } else {
        await prisma.ordenArea.update({
          where: { id: oa.id },
          data: { seg_acumulados: nuevosSeg }
        });
      }

      if (cambio) await recalcularEstadoGlobal(oa.ordenId);
    }
  } catch (error) {
    console.error('Error en tick:', error);
  }
}, N_SEG * 1000);

// Reutilizar helpers
async function registrarEvento(ordenId, evento, detalle, actor = 'Sistema') {
  const orden = await prisma.orden.findUnique({ where: { id: ordenId } });
  await prisma.historial.create({
    data: { ordenId, evento, detalle, estado_global: orden.estado_global, actor }
  });
}

async function recalcularEstadoGlobal(ordenId) {
  const ordenAreas = await prisma.ordenArea.findMany({ where: { ordenId } });
  const estados = ordenAreas.map(oa => oa.estado_parcial);
  let nuevo = 'NUEVA';
  if (estados.every(e => e === 'COMPLETADA')) nuevo = 'COMPLETADA';
  else if (estados.includes('VENCIDA')) nuevo = 'PENDIENTE';
  else if (estados.some(e => ['EN_PROGRESO', 'PENDIENTE'].includes(e))) nuevo = 'EN_PROGRESO';

  await prisma.orden.update({ where: { id: ordenId }, data: { estado_global: nuevo } });
  await registrarEvento(ordenId, 'RECALCULO_GLOBAL', `→ ${nuevo}`);
}