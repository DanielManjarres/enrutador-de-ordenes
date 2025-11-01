const express = require('express');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const router = express.Router();

// === HELPER: Registrar evento en historial ===
async function registrarEvento(ordenId, evento, detalle = '', actor = 'Sistema') {
  const orden = await prisma.orden.findUnique({ where: { id: ordenId } });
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

// === HELPER: Recalcular estado global ===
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

  await registrarEvento(ordenId, 'RECALCULO_GLOBAL', `Estado global → ${nuevoEstado}`);
}

// === POST /api/ordenes - Crear orden ===
router.post('/ordenes', async (req, res) => {
  try {
    const { titulo, descripcion, creador, areas = [] } = req.body;

    if (!titulo || !descripcion || !creador) {
      return res.status(400).json({ error: 'Faltan campos: titulo, descripcion, creador' });
    }

    const orden = await prisma.orden.create({
      data: { titulo, descripcion, creador }
    });

    await registrarEvento(orden.id, 'CREACION', '', creador);

    // Asignar áreas si se envían
    for (const areaId of areas) {
      await prisma.ordenArea.create({
        data: {
          ordenId: orden.id,
          areaId: parseInt(areaId),
          estado_parcial: 'ASIGNADA'
        }
      });
      await registrarEvento(orden.id, 'ASIGNACION', `Área ${areaId} asignada`);
    }

    res.status(201).json({ id: orden.id, mensaje: 'Orden creada', orden });
  } catch (error) {
    res.status(500).json({ error: 'Error al crear orden', detalle: error.message });
  }
});

// === GET /api/ordenes - Listar órdenes (con filtro opcional) ===
router.get('/ordenes', async (req, res) => {
  try {
    const { estado } = req.query;
    const where = estado ? { estado_global: estado } : {};

    const ordenes = await prisma.orden.findMany({
      where,
      include: {
        ordenAreas: {
          include: { area: true }
        },
        historial: {
          orderBy: { timestamp: 'asc' }
        }
      },
      orderBy: { creada_en: 'desc' }
    });

    res.json(ordenes);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener órdenes' });
  }
});

// === GET /api/ordenes/:id - Detalle de orden ===
router.get('/ordenes/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const orden = await prisma.orden.findUnique({
      where: { id },
      include: {
        ordenAreas: { include: { area: true } },
        historial: { orderBy: { timestamp: 'asc' } }
      }
    });

    if (!orden) return res.status(404).json({ error: 'Orden no encontrada' });

    res.json(orden);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener detalle' });
  }
});

// === POST /api/ordenes/:id/asignaciones - Asignar área ===
router.post('/ordenes/:id/asignaciones', async (req, res) => {
  try {
    const ordenId = parseInt(req.params.id);
    const { areaId } = req.body;

    if (!areaId) return res.status(400).json({ error: 'Falta areaId' });

    const existe = await prisma.ordenArea.findUnique({
      where: { ordenId_areaId: { ordenId, areaId } }
    });

    if (existe) return res.status(400).json({ error: 'Área ya asignada' });

    await prisma.ordenArea.create({
      data: { ordenId, areaId, estado_parcial: 'ASIGNADA' }
    });

    await registrarEvento(ordenId, 'ASIGNACION', `Área ${areaId} asignada`);
    await recalcularEstadoGlobal(ordenId);

    res.status(201).json({ mensaje: 'Área asignada' });
  } catch (error) {
    res.status(500).json({ error: 'Error al asignar área' });
  }
});

// === PATCH /api/ordenes/:id/areas/:areaId - Cambiar estado parcial ===
router.patch('/ordenes/:id/areas/:areaId', async (req, res) => {
  try {
    const { id, areaId } = req.params;
    const { estado } = req.body;

    const validos = ['NUEVA', 'ASIGNADA', 'EN_PROGRESO', 'PENDIENTE', 'COMPLETADA', 'CERRADA_SIN_SOLUCION', 'VENCIDA'];
    if (!validos.includes(estado)) {
      return res.status(400).json({ error: 'Estado no válido' });
    }

    const updated = await prisma.ordenArea.updateMany({
      where: { ordenId: parseInt(id), areaId: parseInt(areaId) },
      data: { estado_parcial: estado }
    });

    if (updated.count === 0) return res.status(404).json({ error: 'Asignación no encontrada' });

    await registrarEvento(parseInt(id), 'CAMBIO_ESTADO', `Área ${areaId} → ${estado}`, 'Agente');
    await recalcularEstadoGlobal(parseInt(id));

    res.json({ mensaje: 'Estado actualizado' });
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar estado' });
  }
});

// === GET /api/ordenes/:id/historial - Historial legible ===
router.get('/ordenes/:id/historial', async (req, res) => {
  try {
    const historial = await prisma.historial.findMany({
      where: { ordenId: parseInt(req.params.id) },
      orderBy: { timestamp: 'asc' }
    });
    res.json(historial);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener historial' });
  }
});


module.exports = router;