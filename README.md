# Servidor de WhatsApp (whatsapp-web.js)

Este es el servidor que corre en tu compu, conectado a tu WhatsApp real
(el que escaneaste por QR), para mandar avisos automáticos sin abrir la app.

Ahora vive **adentro de la carpeta del proyecto** (`menuclik/backend-whatsapp`),
pero sigue siendo un programa aparte: no comparte `node_modules` ni se
levanta con el mismo comando que la web. Vas a necesitar 2 terminales
abiertas al mismo tiempo durante la feria.

## Cómo correrlo

1. Instalá sus dependencias (una sola vez, o cuando cambies de compu):
   ```
   cd menuclik/backend-whatsapp
   npm install
   ```
2. Prendelo:
   ```
   node server.js
   ```
   (o `npm start`, es lo mismo)
3. La primera vez te va a pedir escanear el QR (igual que antes). Después
   queda la sesión guardada en `.wwebjs_auth/` (esa carpeta NO se sube a
   ningún repo — ver `.gitignore`), no hace falta escanear de nuevo salvo
   que cierres sesión desde el celular.
4. Dejalo corriendo en segundo plano durante toda la feria.

## Qué endpoints tiene ahora

- `POST /api/enviar-aceptado` → se llama automáticamente cuando aceptás un
  pedido nuevo en el panel admin. Manda "Recibimos tu pedido, lo estamos
  preparando".
- `POST /api/enviar-listo` → se llama automáticamente cuando marcás un
  pedido como "listo". Manda el aviso de que ya puede pasar a retirarlo.

## Importante para el día de la feria

Como este servidor corre en tu compu (no en internet), el panel admin de
MenuClik **tiene que abrirse desde esa misma compu** (o desde otro
dispositivo en el mismo WiFi, cambiando la URL en Configuración →
"Servidor de WhatsApp"). Si abrís el panel admin publicado en Firebase
Hosting (https), el navegador va a bloquear la conexión a este servidor por
seguridad. La forma más simple y segura para el sábado es:

```
cd menuclik
npm run dev
```

Y usar ese link (`http://localhost:5173/admin`) en la misma compu que tiene
este servidor de WhatsApp prendido. El menú del cliente (el que ve la gente
al escanear el QR) sí lo podés dejar publicado online como siempre — ese no
necesita este servidor.
