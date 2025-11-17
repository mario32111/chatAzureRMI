import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import http from "http"; // 1. Importar http
import { setupSocket } from "./config/socket.js"; // 2. Importar la función de configuración

import routes from "./routes/index.js";

// --- Configuración de rutas de archivo para ES Modules ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app); // 3. Crear servidor HTTP
const io = setupSocket(server); // 4. Inicializar Socket.IO y obtener la instancia

app.use(cors());
app.use(express.json());

// 5. Middleware para inyectar 'io' en las peticiones
app.use((req, res, next) => {
  req.io = io;
  next();
});

// --- Servir archivos estáticos (como chat.js) ---
app.use(express.static(path.join(__dirname, "public")));

// --- Configurar EJS como motor de plantillas ---
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "view"));

// --- Usar las rutas ---
app.use("/", routes);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => // 6. Usar server.listen en lugar de app.listen
  console.log(`Servidor escuchando en http://localhost:${PORT}`)
);
