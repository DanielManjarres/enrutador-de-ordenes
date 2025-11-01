require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const ordenesRoutes = require('./routes/ordenes');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Rutas API
app.use('/api', ordenesRoutes);

// Frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor en http://localhost:${PORT}`);
  console.log(`Prueba con: curl -X POST http://localhost:${PORT}/api/ordenes -d "{\"titulo\":\"Test\",\"descripcion\":\"Desc\",\"creador\":\"yo\"}" -H "Content-Type: application/json"`);
  
  // Iniciar tick
  require('./jobs/tick');
});