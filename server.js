const express = require('express');
const cors = require('cors');
const qrcode = require('qrcode-terminal');
const QRCode = require('qrcode');
const { default: makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason } = require('@whiskeysockets/baileys');

const app = express();
app.use(cors());
app.use(express.json());

const AUTH_DIR = './auth_info';
let estadoServidor = 'conectando';
let ultimaQR = null;
let ultimoError = '';
let sock = null;
let authState = null;
let saveCreds = null;
let allowReconnect = true;

async function inicializarAuthState() {
  if (!authState) {
    const state = await useMultiFileAuthState(AUTH_DIR);
    authState = state.state;
    saveCreds = state.saveCreds;
  }
  return { state: authState, saveCreds };
}

function formatearNumero(telefono) {
  let numeroLimpio = telefono.replace(/\D/g, '');
  if (numeroLimpio.length === 10) {
    numeroLimpio = `549${numeroLimpio}`;
  }
  return numeroLimpio;
}

function obtenerJid(numeroLimpio) {
  return `${numeroLimpio}@s.whatsapp.net`;
}

async function crearSocket() {
  const { state, saveCreds } = await inicializarAuthState();
  let version = [2, 2334, 5];
  try {
    const { version: latestVersion } = await fetchLatestBaileysVersion();
    version = latestVersion;
  } catch (error) {
    console.warn('⚠️ No se pudo obtener la versión más reciente de Baileys, usando versión por defecto.', error.message || error);
  }

  const socket = makeWASocket({
    auth: state,
    printQRInTerminal: false,
    version,
  });

  socket.ev.on('creds.update', saveCreds);

  socket.ev.on('connection.update', async (update) => {
    const { connection, qr, lastDisconnect } = update;

    if (qr) {
      estadoServidor = 'qr';
      ultimoError = '';
      console.log('\n--- ESCANEA ESTE CÓDIGO QR CON TU WHATSAPP ---');
      qrcode.generate(qr, { small: true });
      try {
        ultimaQR = await QRCode.toDataURL(qr);
      } catch (error) {
        console.error('❌ No se pudo generar el QR en base64:', error);
        ultimaQR = null;
      }
    }

    if (connection === 'open') {
      estadoServidor = 'ready';
      ultimaQR = null;
      ultimoError = '';
      console.log('✅ ¡Servidor de WhatsApp conectado y listo para enviar mensajes!');
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      if (statusCode === DisconnectReason.loggedOut) {
        estadoServidor = 'disconnected';
        ultimoError = 'Sesión cerrada. Presiona actualizar QR para reconectar.';
        console.warn('⚠️ WhatsApp desconectado y cerrado (logout).');
      } else if (allowReconnect) {
        estadoServidor = 'conectando';
        ultimoError = `Conexión cerrada: ${lastDisconnect?.error || 'Desconocido'}`;
        console.warn('⚠️ Conexión cerrada. Reintentando en 3 segundos...');
        setTimeout(() => iniciarCliente(), 3000);
      }
    }
  });

  return socket;
}

async function iniciarCliente() {
  allowReconnect = true;
  if (sock) {
    try {
      sock.ev.removeAllListeners();
      await sock.logout().catch((error) => {
        console.warn('⚠️ No se pudo cerrar el socket anterior antes de iniciar uno nuevo:', error.message || error);
      });
      sock.end();
    } catch (error) {
      console.warn('⚠️ Error al limpiar socket anterior:', error.message || error);
    }
    sock = null;
  }

  estadoServidor = 'conectando';
  ultimoError = '';
  ultimaQR = null;
  sock = await crearSocket();
}

async function reiniciarClienteParaQR() {
  allowReconnect = false;
  if (sock) {
    try {
      sock.ev.removeAllListeners();
      await sock.logout().catch((error) => {
        console.warn('⚠️ No se pudo hacer logout antes de refrescar el QR:', error.message || error);
      });
      sock.end();
    } catch (error) {
      console.warn('⚠️ Error al limpiar socket al refrescar QR:', error.message || error);
    }
    sock = null;
  }
  await iniciarCliente();
}

async function enviarYResponder(res, telefono, mensaje, etiquetaLog) {
  if (!telefono) {
    return res.status(400).json({ success: false, error: 'Falta el número de teléfono' });
  }
  if (!sock) {
    return res.status(500).json({ success: false, error: 'WhatsApp no está inicializado todavía' });
  }

  try {
    const numeroLimpio = formatearNumero(telefono);
    const chatId = obtenerJid(numeroLimpio);
    await sock.sendMessage(chatId, { text: mensaje });
    console.log(`📩 [${etiquetaLog}] Mensaje enviado a ${numeroLimpio}`);
    res.json({ success: true, message: 'Mensaje enviado correctamente' });
  } catch (error) {
    console.error(`❌ [${etiquetaLog}] Error al enviar el mensaje:`, error);
    res.status(500).json({ success: false, error: error.message || 'Error al enviar el mensaje' });
  }
}

app.post('/api/enviar-aceptado', async (req, res) => {
  const { telefono, nombreCliente, idPedido } = req.body;
  const mensaje = `¡Hola ${nombreCliente || ''}! 👋 Recibimos tu pedido #${idPedido || ''} y ya lo estamos preparando. Te avisamos apenas esté listo para retirar. 🍽️`;
  await enviarYResponder(res, telefono, mensaje, 'aceptado');
});

app.post('/api/enviar-listo', async (req, res) => {
  const { telefono, nombreCliente, idPedido } = req.body;
  const mensaje = `¡Hola ${nombreCliente || ''}! 👋 Tu pedido #${idPedido || ''} ya está listo. ¡Podés pasar a retirarlo! 🍕\n\n💡 *Tip:* ¡Agendanos en tus contactos para participar de cupones de descuento y promociones exclusivas!`;
  await enviarYResponder(res, telefono, mensaje, 'listo');
});

app.get('/api/estado', (req, res) => {
  res.json({
    estado: estadoServidor,
    qr: ultimaQR,
    ultimoError,
  });
});

app.post('/api/refresh-qr', async (req, res) => {
  try {
    await reiniciarClienteParaQR();
    res.json({ success: true, message: 'Solicitando nuevo QR. Espera unos segundos y vuelve a comprobar el estado.' });
  } catch (error) {
    console.error('❌ Error al refrescar el QR:', error);
    res.status(500).json({ success: false, error: error.message || 'Error desconocido' });
  }
});

const PUERTO = 3001;
const servidor = app.listen(PUERTO, () => {
  console.log(`🚀 Servidor corriendo en http://localhost:${PUERTO}`);
  iniciarCliente();
});

servidor.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`❌ El puerto ${PUERTO} ya está en uso. Cierra el proceso que ya usa http://localhost:${PUERTO} y vuelve a iniciar el servidor.`);
  } else {
    console.error('❌ Error al iniciar el servidor de WhatsApp:', error);
  }
  process.exit(1);
});
