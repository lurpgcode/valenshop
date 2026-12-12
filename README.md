# Valen Shop Web (`@valen.shop.vzla`)

Tienda virtual y panel de administración independiente para **Valen Shop** (Barquisimeto, Venezuela), con catálogo sincronizado desde Telegram, tasa oficial del BCV automática, carrito con redirección verificada a WhatsApp Business y backend seguro en Firebase + Vercel.

## Scripts principales
- `npm run dev` — Servidor local de desarrollo
- `npm run build` — Compilación de producción (TypeScript + Vite)
- `npm run sync:telegram` — Importar productos de canales públicos de Telegram
- `npm run bot:telegram` — Bot local de sincronización en vivo (`@ValenShopbot`)
- `npm run webhook:register <https://tu-web.vercel.app>` — Activar webhook 24/7 en Vercel

## Variables de entorno
Consulta `.env.example` para configurar Firebase (`valenshopweb`), contactos oficiales inmutables de WhatsApp, aislamiento del panel admin (`VITE_DISABLE_ADMIN_PANEL=true` en la tienda pública) y secretos del webhook de Telegram en Vercel.
