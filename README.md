# Playercard

Convierte un perfil público de Steam en una tarjeta para compartir, en el formato que necesites:

| Formato    | Tamaño      | Para                                   |
| ---------- | ----------- | -------------------------------------- |
| Horizontal | 1920 × 1080 | YouTube, Twitter/X, fondos de pantalla |
| Historia   | 1080 × 1920 | Stories de Instagram/Facebook, Reels, TikTok |
| Cuadrado   | 1080 × 1080 | Feed de Instagram, Discord             |
| Vertical   | 1080 × 1350 | Feed de Instagram (4:5)                |

Se exporta como PNG o como video MP4 (10 o 20 s, con loop perfecto). En el celular, el botón **Compartir** abre el menú nativo y permite mandarlo directo a Instagram.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

Se despliega en Vercel sin configuración extra. No necesita API key de Steam.

## Cómo funciona

- `GET /api/profile?profile=<url | steamid64 | código de amigo | vanity>`: lee la página pública del perfil (`steamcommunity.com`) y su versión `?xml=1`, y devuelve nivel, estadísticas, insignia destacada, escaparate de juego favorito, juegos recientes, avatar, marco, fondo, bio con emoticones, etc. ([src/lib/steam.ts](src/lib/steam.ts))
- `GET /api/asset?src=<url>`: proxy de imágenes solo para dominios de Steam, para que el canvas no quede "tainted" al exportar ([src/app/api/asset/route.ts](src/app/api/asset/route.ts)).
- La tarjeta se dibuja en un `<canvas>` ([src/lib/render.ts](src/lib/render.ts)), así la vista previa, el PNG y el video salen idénticos en cualquier resolución.
- El video se graba con `MediaRecorder` sobre el canvas (MP4/H.264 en Chrome y Edge; WebM como respaldo).

Enlaces directos: `/?p=<perfil>&format=story` carga un perfil y un formato al abrir.

Proyecto independiente, sin afiliación con Valve ni Steam.
