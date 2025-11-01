-- CreateTable
CREATE TABLE "areas" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "responsable" TEXT NOT NULL,
    "contacto" TEXT
);

-- CreateTable
CREATE TABLE "ordenes" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "creador" TEXT NOT NULL,
    "estado_global" TEXT NOT NULL DEFAULT 'NUEVA',
    "creada_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "orden_area" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "ordenId" INTEGER NOT NULL,
    "areaId" INTEGER NOT NULL,
    "estado_parcial" TEXT NOT NULL DEFAULT 'NUEVA',
    "seg_acumulados" INTEGER NOT NULL DEFAULT 0,
    "asignada_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "orden_area_ordenId_fkey" FOREIGN KEY ("ordenId") REFERENCES "ordenes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "orden_area_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "areas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "historial" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "ordenId" INTEGER NOT NULL,
    "evento" TEXT NOT NULL,
    "detalle" TEXT,
    "estado_global" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT NOT NULL,
    CONSTRAINT "historial_ordenId_fkey" FOREIGN KEY ("ordenId") REFERENCES "ordenes" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "areas_nombre_key" ON "areas"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "orden_area_ordenId_areaId_key" ON "orden_area"("ordenId", "areaId");
