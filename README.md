# Generador de webs con IA

Web estilo Lovable: describes la web que quieres, una IA (Mistral) genera el código
(`index.html`, `styles.css`, `script.js`), lo ves en una vista previa en vivo, puedes
seguir pidiendo cambios, descargar los archivos en ZIP y **publicar en tu propio
alojamiento** con subdominio personalizado.

## Características

- 🤖 Generación de webs completas con la API de Mistral (`mistral-large-latest`)
- 💬 Chat iterativo: pide cambios sobre el sitio ya generado
- 👁️ Vista previa en vivo en un iframe aislado
- 📁 Visor de código con copiar y descargar cada archivo, y ZIP completo
- 🔌 Conector de alojamiento genérico: el usuario mete la **URL de la API de su
  hosting** y su **API key** desde la propia web
- 🚀 Botón **Publicar** (aparece al conectar el alojamiento) que pide el
  **subdominio** deseado y despliega el sitio
- ⏰ **Tareas programadas**: día + hora + descripción + subdominio; cuando llega
  la hora, el servidor genera la web en la nube y la publica automáticamente
- ☁️ Integraciones incluidas: **Netlify** y **Vercel** (detectadas por la URL) + modo genérico

## Uso

```bash
npm install
npm start          # http://localhost:3000
```

Configura la clave de Mistral de cualquiera de estas formas:

1. Variable de entorno `MISTRAL_API_KEY` (o archivo `.env`, ver `.env.example`), o
2. Desde la web: botón **⚙️ Clave IA** (se guarda solo en el `localStorage` de tu navegador,
   nunca en el servidor ni en el repositorio).

## Tareas programadas

Con el alojamiento conectado, abre **⏰ Tareas** y programa las que quieras:
día, hora, descripción de la web y subdominio. A la hora indicada, el servidor
ejecuta la tarea en segundo plano: genera la web con la descripción y la publica
con ese subdominio. Verás el estado de cada tarea (programada, en curso,
publicada con su enlace, o error) y puedes ejecutarla manualmente o borrarla.

Las tareas se guardan en `data/tasks.json` (ignorado por git) y sobreviven a
reinicios del servidor; si uno ocurre a mitad de ejecución, la tarea se vuelve
a programar. Ten en cuenta que ese archivo contiene las claves de la tarea, así
que protege la máquina donde corre el servidor.

## Despliegue en Netlify

El proyecto también corre como app serverless en Netlify: `netlify/functions/`
contiene las funciones (`generate`, `publish`, `zip`, `tasks`, `health`) y
`scheduler.mjs`, una función programada que ejecuta cada minuto las tareas
pendientes. Las tareas se guardan en Netlify Blobs (store `generador-tasks`).
Para desplegar: `npm install` y `netlify deploy --prod` con el CLI, o conecta
el repo en el panel de Netlify (lee `netlify.toml` automáticamente).

## Publicar en tu alojamiento

Pulsa **Conectar alojamiento** e introduce:

| Campo | Netlify | Vercel | Otro hosting |
|---|---|---|---|
| URL de la API | `https://api.netlify.com` | `https://api.vercel.com` | la URL de tu API |
| API key | token personal de Netlify | token de Vercel | tu API key |

Al guardar, aparece el botón **Publicar**: introduce el subdominio que quieras
(p. ej. `mi-tienda`) y la app despliega el sitio.

- **Netlify** → crea/despliega el sitio y queda en `https://<subdominio>.netlify.app`
- **Vercel** → despliega el proyecto y queda en `https://<subdominio>.vercel.app`
- **Genérico** → tu API debe aceptar `POST <url>` con:

```json
{
  "subdomain": "mi-tienda",
  "files": [{ "path": "index.html", "content": "..." }]
}
```

con cabecera `Authorization: Bearer <api-key>`, y devolver `{"url": "https://..."}`.

## Estructura

```
server.js            Servidor Express (API + estáticos)
src/ai.js            Cliente de Mistral y prompt de generación
src/publish.js       Conectores de publicación (Netlify, Vercel, genérico)
src/zip.js           Empaquetado ZIP
public/              Frontend (chat, vista previa, código, publicación)
```

## Seguridad

Las claves nunca se guardan en el servidor ni se escriben en el repositorio:
la de Mistral va por variable de entorno o `localStorage`, y la del alojador
solo en `localStorage` del navegador. No compartas tus claves en chats ni commits.
