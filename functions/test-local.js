const fetch = require('node-fetch'); // O usa axios si prefieres
// Si usas Node 18+ fetch es nativo, si no, necesitas instalar node-fetch o quitar esta linea

const PROJECT_ID = 'ziely-platform'; // O tu project ID real si configuraste 'firebase use'
const REGION = 'us-central1';
const FUNCTION_URL = `http://127.0.0.1:5001/${PROJECT_ID}/${REGION}/emailIngress`;

async function testEmail() {
    console.log('📨 Enviando correo de prueba a:', FUNCTION_URL);

    const mockEmail = {
        from: "ticket@cooweb.ai",
        to: "sa@cooweb.co",
        subject: "No puedo iniciar sesión",
        text: "Hola Ziely, cuando intento entrar con Google me sale error 500. ¿Qué hago?"
    };

    try {
        const response = await fetch(FUNCTION_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(mockEmail)
        });

        const data = await response.json();
        console.log('✅ Respuesta del servidor:', data);
    } catch (error) {
        console.error('❌ Error:', error);
    }
}

testEmail();
