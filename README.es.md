# Playercard

[English](README.md) · **Español**

Convierte un perfil público de Steam en una tarjeta para compartir en cualquier formato: horizontal, historia de Instagram, cuadrado o 4:5. Se exporta como PNG o como video MP4 en loop.

**Pruébalo: [steam-playercard.vercel.app](https://steam-playercard.vercel.app/)**

![La misma tarjeta exportada en formato horizontal y de historia de Instagram](docs/preview.webp)

La tarjeta muestra tu avatar con su marco, nivel, insignia destacada, emoticones de la bio, estadísticas, un escaparate con tu juego favorito o uno reciente, tu código de amigo y un QR a tu perfil. Todo va sobre el fondo de tu propio perfil.

## Funciones

- **Cuatro formatos**

  | Formato    | Tamaño      | Para                                          |
  | ---------- | ----------- | --------------------------------------------- |
  | Horizontal | 1920 × 1080 | YouTube, Twitter/X, fondos de pantalla        |
  | Historia   | 1080 × 1920 | Stories de Instagram/Facebook, Reels, TikTok  |
  | Cuadrado   | 1080 × 1080 | Feed de Instagram, Discord                    |
  | Vertical   | 1080 × 1350 | Feed de Instagram (4:5)                       |

- **Modos de ajuste del fondo.** *Centrado + desenfoque* muestra el fondo completo y rellena el resto con una copia desenfocada. *Mosaico* lo repite, con opción de espejarlo para que empalme sin cortes. *Recortar* llena el lienzo.
- **Edición directa.** En la vista previa puedes arrastrar, pellizcar (o Ctrl + rueda) y dar doble toque. Si el gesto empieza sobre la tarjeta, la mueve o cambia su tamaño; en cualquier otra parte, mueve o hace zoom al fondo.
- **12 temas de color**, además de colores base y acento personalizados en hex. El contraste del texto se ajusta solo.
- **Control del contenido.** Elige el juego del escaparate o arma uno propio con tu arte y tu logo. Escoge hasta 4 estadísticas, cambia el nombre, el usuario, la bio y la ubicación, y oculta o muestra cada sección.
- **Efectos.** Partículas en loop con color y densidad configurables, a 30 o 60 FPS, en videos de 10 o 20 s.
- **Enlaces para compartir.** *Copiar enlace* guarda el diseño completo en la URL. Al pegarlo en Discord, WhatsApp, X o Slack, la vista previa muestra esa misma tarjeta, y al abrirlo se carga el editor con el diseño, listo para modificar.
- **Editor pensado para el celular.** En el teléfono la vista previa queda fija arriba mientras ajustas, y **Compartir** abre el menú nativo para publicar directo en Instagram.
- **Zonas seguras de Stories.** Hay guías opcionales que muestran dónde tapa la interfaz de Instagram, y la tarjeta no se puede arrastrar a esas franjas.
- **Tres idiomas.** La interfaz y la tarjeta están en español, inglés y portugués.
- **Sin API key.** Los datos salen de la página pública del perfil.

## Cómo empezar

Requiere Node.js 20 o superior.

```bash
npm install
npm run dev        # http://localhost:3000
```

Build de producción:

```bash
npm run build
npm start
```

Para abrir el servidor de desarrollo desde un teléfono en la misma red, usa la IP local de tu computador (por ejemplo `http://192.168.1.20:3000`). Los orígenes de la red local ya están permitidos en [`next.config.ts`](next.config.ts).

### Despliegue

Se despliega en [Vercel](https://vercel.com) sin configuración extra. También funciona en cualquier lugar donde corra Next.js, porque solo necesita un servidor Node para sus rutas de API.

| Variable de entorno           | Por defecto     | Descripción                                                     |
| ----------------------------- | --------------- | --------------------------------------------------------------- |
| `NEXT_PUBLIC_DEFAULT_PROFILE` | *(vacío)*       | Perfil de Steam que se muestra en la primera visita y con "Ver ejemplo". Vacío muestra a "Nova", el perfil de ejemplo incluido. |
| `SITE_URL`                    | URL de producción de Vercel | Dominio público que usan las etiquetas de vista previa. Solo hace falta fuera de Vercel. |

### Enlaces para compartir

`/?p=<perfil>&format=story&c=<config>` abre un perfil con un formato y un diseño específicos. `<perfil>` puede ser la URL del perfil, un SteamID64, un código de amigo o el nombre de URL personalizada. `c` guarda solo las opciones que cambian respecto a los valores por defecto, como JSON en base64url; *Copiar enlace* lo arma por ti. Las imágenes que subes se quedan en tu dispositivo y no van en el enlace.

## Cómo funciona

```
src/
├── app/
│   ├── api/profile/route.ts   GET /api/profile?profile=…   → JSON del perfil
│   ├── api/asset/route.ts     GET /api/asset?src=…         → proxy de imágenes
│   └── api/og/route.ts        GET /api/og?p=…&c=…          → imagen de vista previa
├── assets/fonts/              Inter, para dibujar en el servidor
├── lib/demo.ts                "Nova", el perfil de ejemplo (arte: scripts/demo-art.mjs → public/demo)
├── lib/
│   ├── steam.ts               lectura del perfil (HTML + ?xml=1)
│   ├── render.ts              renderer en canvas: tarjeta, fondo, partículas
│   ├── share.ts               codificación y validación de los enlaces
│   ├── og.ts                  el renderer en el servidor (@napi-rs/canvas)
│   ├── themes.ts              temas de color
│   └── i18n.ts                textos de la UI y la tarjeta (es/en/pt)
└── components/
    ├── Studio.tsx             interfaz del editor, exportación
    └── usePreviewGestures.ts  arrastrar / pellizcar / doble toque
```

- **`/api/profile`** identifica el perfil a partir de lo que escribiste y lee la página pública de `steamcommunity.com` y su variante `?xml=1`. De ahí saca el nivel, las estadísticas, la insignia destacada, los escaparates, el marco del avatar, el fondo y los emoticones de la bio. Acepta URL del perfil, SteamID64, código de amigo, `STEAM_0:X:Y`, `[U:1:N]` o nombre de URL personalizada.
- **`/api/asset`** es un proxy de imágenes que solo acepta los CDN de Steam. Algunos no envían cabeceras CORS, y sin el proxy el canvas quedaría "contaminado" y no se podría exportar.
- **Renderizado.** Todo se dibuja en un `<canvas>`, así que la vista previa, el PNG y el video salen idénticos en cualquier resolución. Las partículas dependen del tiempo dentro de la duración del clip, por eso el video hace un loop perfecto.
- **Video.** El canvas se graba con `MediaRecorder` en tiempo real: MP4/H.264 en Chrome y Edge, WebM en el resto.
- **Vistas previas de enlaces.** Las etiquetas Open Graph de la página apuntan a `/api/og` con los mismos parámetros del enlace. Esa ruta corre el mismo renderer en el servidor con `@napi-rs/canvas` y devuelve un JPEG de 1200 × 630. Siempre es horizontal, porque las apps de chat recortan las imágenes verticales. El CDN guarda cada imagen por un día.

## Limitaciones

- **El perfil tiene que ser público.** De un perfil privado solo se muestran el nombre, el avatar y el nivel.
- **Los datos salen del HTML público de Steam.** Si Steam cambia el marcado de su página, hay que actualizar el parser en [`src/lib/steam.ts`](src/lib/steam.ts).
- **El video se graba en tiempo real.** Deja la pestaña abierta y visible hasta que termine. Chrome o Edge de escritorio dan el mejor resultado.

## Agradecimientos

Inspirado en [Cardframe](https://cardframe-vert.vercel.app/). Playercard es una implementación independiente escrita desde cero, que agrega más formatos, modos de fondo y edición directa sobre la vista previa.

Hecho con [Next.js](https://nextjs.org), [cheerio](https://cheerio.js.org), [node-qrcode](https://github.com/soldair/node-qrcode) y [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas). La interfaz usa la tipografía [Inter](https://rsms.me/inter/), bajo la SIL Open Font License 1.1. Una copia de Inter va incluida en [`src/assets/fonts`](src/assets/fonts) junto con [su licencia](src/assets/fonts/OFL.txt).

## Licencia

El código fuente se publica bajo la [Licencia MIT](LICENSE).

La licencia cubre solo el código de este proyecto. Steam y el logo de Steam son marcas registradas de Valve Corporation. Los avatares, fondos de perfil, insignias, emoticones y el arte de los juegos que aparecen en las tarjetas pertenecen a sus respectivos dueños.

Playercard no está afiliado, respaldado ni patrocinado por Valve ni por Steam.
