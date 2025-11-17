import { Server } from "socket.io";

function setupSocket(server) {
    const io = new Server(server, {
        cors: {
            origin: ["http://localhost:8080", "http://localhost:8081", "http://localhost:3000"],
            methods: ["GET", "POST"]
        }
    });

    io.on('connection', (socket) => {
        console.log('a user connected with id:', socket.id);

        // --- Notificar al cliente que está listo y enviarle su ID ---
        socket.emit('connection_ready', { socketId: socket.id });

        socket.on('disconnect', () => {
            console.log('user disconnected');
        });
    });

    return io;
}

export { setupSocket };