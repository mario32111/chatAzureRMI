/**
 * Lógica de cliente (front-end) para la arquitectura
 * de "RMI" simulada con Callbacks de WebSocket (Socket.IO).
 */

// --- Variables Globales ---
let messagesContainer;
let chatForm;
let messageInput;
let socket; // Nuestra conexión permanente
let currentSocketId = null; // Nuestro "canal de callback"
let isAiTyping = false; // Controla el estado de la IA
let accumulatedAiResponse = ""; // Acumula los chunks de la IA

// 🚨 ¡CAMBIAR ESTO! Debe coincidir con MY_SECRET_KEY en tu .env
const MY_SECRET_KEY = "clave_secreta_super_dificil_123"; 

/**
 * Se ejecuta cuando el DOM está completamente cargado.
 */
document.addEventListener('DOMContentLoaded', () => {
    // Asignar elementos del DOM
    messagesContainer = document.getElementById('messages-container');
    chatForm = document.getElementById('chat-form');
    messageInput = document.getElementById('messageInput');

    if (!messagesContainer || !chatForm || !messageInput) {
        console.error("Error: No se encontraron uno o más elementos del DOM.");
        return;
    }

    // 1. Limpiar los mensajes de ejemplo
    messagesContainer.innerHTML = '';
    
    // 2. Conectar al servidor de Socket.IO
    connectToSocket();

    // 3. Añadir el listener al formulario
    chatForm.addEventListener('submit', handleSendMessage);
});

/**
 * Establece la conexión con Socket.IO y define los listeners
 * para los "Callbacks Remotos".
 */
function connectToSocket() {
    // ❗️ Apunta al puerto 3000 (o el puerto de tu servidor)
    socket = io('http://localhost:3000');

    // Callback: El servidor confirma la conexión
    socket.on('connection_ready', (data) => {
        console.log(`[Socket.IO] Conectado. Mi ID de callback es: ${data.socketId}`);
        currentSocketId = data.socketId;
        renderMessage("¡Conectado al servidor de IA!", 'system');
    });

    // --- EL CORAZÓN DE LOS CALLBACKS ---

    // Callback: 'ai_chunk' (La IA está escribiendo)
    socket.on('ai_chunk', (data) => {
        hideLoadingIndicator(); // Ocultar el "..."
        if (!isAiTyping) {
            // Primera vez que recibimos un chunk
            isAiTyping = true;
            accumulatedAiResponse = data.chunk; // Empezar
            renderMessage(accumulatedAiResponse, 'ai', true); // Renderizar por primera vez
        } else {
            // Actualizar el mensaje existente
            accumulatedAiResponse += data.chunk;
            updateLastAiMessage(accumulatedAiResponse);
        }
    });

    // Callback: 'ai_end' (La IA terminó de escribir)
    socket.on('ai_end', (data) => {
        isAiTyping = false;
        accumulatedAiResponse = ""; // Resetear acumulador
        console.log("Stream finalizado:", data.fullResponse);
    });

    // Callback: 'remote_error' (Algo salió mal en el servidor)
    socket.on('remote_error', (error) => {
        console.error('[Error Remoto]', error.message, error.details);
        renderMessage(`Error del servidor: ${error.message}`, 'error');
        isAiTyping = false;
        hideLoadingIndicator(); 
    });

    socket.on('disconnect', () => {
        renderMessage("Desconectado del servidor. Intentando reconectar...", 'error');
        currentSocketId = null;
    });
}

/**
 * Maneja el envío del formulario.
 * Llama al "Método Remoto" en el servidor.
 * @param {Event} event - El evento de envío del formulario.
 */
async function handleSendMessage(event) {
    event.preventDefault(); 
    const messageText = messageInput.value.trim();

    if (messageText === '' || !currentSocketId) {
        if (!currentSocketId) console.error("No se puede enviar, no hay ID de socket.");
        return;
    }

    // 1. Renderizar el mensaje del usuario
    renderMessage(messageText, 'user');

    // 2. Crear el historial de mensajes
    const conversationHistory = [
        { role: 'system', content: 'Eres un asistente de IA útil y conciso.' },
        { role: 'user', content: messageText }
        // ❗️ En una app real, aquí deberías leer el historial
    ];

    // 3. Limpiar el input
    messageInput.value = '';
    messageInput.style.height = 'auto'; 

    // 4. Mostrar indicador de carga
    showLoadingIndicator();

    try {
        // 5. Llamar al "Método Remoto" (RMI)
        // Usamos una ruta relativa ('/chat') porque el HTML
        // se sirve desde el MISMO servidor (localhost:3001)
        const response = await fetch('/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                // Requisito: Seguridad Simple
                'Authorization': `Bearer ${MY_SECRET_KEY}` 
            },
            body: JSON.stringify({
                messages: conversationHistory,
                socketId: currentSocketId // Le decimos al servidor a quién "llamar de vuelta"
            })
        });

        if (response.status === 401) {
             hideLoadingIndicator();
            renderMessage("Error de autenticación: API Key inválida.", 'error');
            return;
        }

        if (response.status !== 202) { // 202 = Accepted
            hideLoadingIndicator();
            const errorData = await response.json();
            throw new Error(`El servidor rechazó el trabajo: ${errorData.error || response.statusText}`);
        }

        const data = await response.json();
        console.log(`[RMI] Trabajo aceptado por el servidor:`, data.message);
        // Ahora solo esperamos los callbacks 'ai_chunk'

    } catch (error) {
        console.error('Error al llamar al método remoto:', error);
        hideLoadingIndicator();
        renderMessage(`Error de conexión: ${error.message}`, 'error');
    }
}

// --- Funciones de Renderizado (Helpers) ---

/**
 * Renderiza un mensaje *nuevo* en el contenedor.
 * @param {string} text - El texto del mensaje.
 * @param {'user' | 'ai' | 'system' | 'error'} type - El tipo de mensaje.
 * @param {boolean} [isStreaming=false] - Si es true, añade un ID para futura actualización.
 */
function renderMessage(text, type, isStreaming = false) {
    let messageHtml = '';
    // Sanitización básica para evitar inyección de HTML
    const sanitizedText = text.replace(/<[^>]*>?/gm, ''); 
    
    // Asignar un ID único si es un mensaje de IA en streaming
    const streamingId = (type === 'ai' && isStreaming) ? `ai-msg-${Date.now()}` : '';

    switch(type) {
        case 'ai':
            messageHtml = `
                <div class="flex items-start gap-3">
                    <div class="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                          <path fill-rule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82.42l1.38 2.07A1 1 0 0117.82 11H14.18a1 1 0 01-.82-.42L12 8.5V18a1 1 0 01-2 0V8.5l-1.38 2.07a1 1 0 01-.82.42H5.18a1 1 0 01-.38-1.928l2-1A1 1 0 017 7h4V2a1 1 0 01.3-.7l.1-.1a1 1 0 01.9-.154z" clip-rule="evenodd" />
                        </svg>
                    </div>
                    <div id="${streamingId}" class="p-3 bg-gray-100 rounded-2xl rounded-tl-none text-gray-800 max-w-[80%]">
                        ${sanitizedText}
                    </div>
                </div>`;
            break;
        case 'user':
            messageHtml = `
                <div class="flex items-start gap-3 justify-end">
                    <div class="p-3 bg-blue-600 rounded-2xl rounded-tr-none text-white max-w-[80%]">
                        ${sanitizedText}
                    </div>
                    <div class="flex-shrink-0 w-8 h-8 rounded-full bg-gray-200 text-gray-700 flex items-center justify-center">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                          <path fill-rule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clip-rule="evenodd" />
                        </svg>
                    </div>
                </div>`;
            break;
        case 'error':
             messageHtml = `
                <div class="flex items-start gap-3">
                    <div class="flex-shrink-0 w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    </div>
                    <div class="p-3 bg-red-100 text-red-800 rounded-2xl rounded-tl-none max-w-[80%]">
                        ${sanitizedText}
                    </div>
                </div>`;
            break;
        case 'system':
             messageHtml = `
                <div class="flex justify-center">
                    <div class="p-2 bg-gray-200 text-gray-600 text-xs rounded-lg shadow-sm">
                        ${sanitizedText}
                    </div>
                </div>`;
            break;
    }

    if (messagesContainer) {
        messagesContainer.insertAdjacentHTML('beforeend', messageHtml);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
}

/**
 * Actualiza el contenido del *último* mensaje de IA.
 * @param {string} text - El nuevo texto completo.
 */
function updateLastAiMessage(text) {
    // Busca el último mensaje de IA que se está escribiendo
    const lastMessage = messagesContainer.querySelector('.flex.items-start.gap-3:last-child div[id^="ai-msg-"]');
    
    if (lastMessage) {
        lastMessage.innerHTML = text.replace(/<[^>]*>?/gm, ''); // Sanitizar
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
}

function showLoadingIndicator() {
    // Evita múltiples indicadores
    if (document.getElementById('loading-indicator')) return;

    const loadingHtml = `
        <div id="loading-indicator" class="flex items-start gap-3">
            <div class="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fill-rule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82.42l1.38 2.07A1 1 0 0117.82 11H14.18a1 1 0 01-.82-.42L12 8.5V18a1 1 0 01-2 0V8.5l-1.38 2.07a1 1 0 01-.82.42H5.18a1 1 0 01-.38-1.928l2-1A1 1 0 017 7h4V2a1 1 0 01.3-.7l.1-.1a1 1 0 01.9-.154z" clip-rule="evenodd" />
                </svg>
            </div>
            <div class="p-3 bg-gray-100 rounded-2xl rounded-tl-none text-gray-800 max-w-[80%]">
                <!-- Animación simple de "escribiendo..." -->
                <div class="flex space-x-1">
                    <div class="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style="animation-delay: -0.3s;"></div>
                    <div class="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style="animation-delay: -0.15s;"></div>
                    <div class="w-2 h-2 bg-gray-500 rounded-full animate-bounce"></div>
                </div>
            </div>
        </div>`;
    
    if (messagesContainer) {
        messagesContainer.insertAdjacentHTML('beforeend', loadingHtml);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
}

/**
 * Oculta el indicador de carga.
 */
function hideLoadingIndicator() {
    const loadingIndicator = document.getElementById('loading-indicator');
    if (loadingIndicator) {
        loadingIndicator.remove();
    }
}