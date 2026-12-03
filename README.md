# Última Ronda · DevHub

Portal público del desarrollo de Última Ronda: instalaciones, planos seleccionados, evolución artística y diario de desarrollo. Aplicación estática, sin servidor ni base de datos. No contiene el código del juego ni documentación de producción.

## Ejecutar y validar

Con Node.js 24 y Python 3:

    node --test tests/schema.test.mjs
    node prepare-site.mjs
    python -m http.server 8080 --directory dist

Abrir http://localhost:8080. Para repetir la preparación, borrar únicamente la carpeta generada dist. Las pruebas de navegador de CI emplean Chromium de Playwright.

## Contenido y revisión

La edición inicial data/content.json está intencionadamente vacía (status: unpublished). El portal no muestra números inventados. Una edición aprobada debe cumplir schema.mjs: únicamente métricas agregadas y sus series diarias, textos editoriales, resúmenes de ubicaciones y, opcionalmente, ilustraciones revisadas bajo media/ (PNG/JPEG/WebP/AVIF). No se aceptan borradores, URLs remotas ni campos adicionales. Los textos y las imágenes siguen necesitando revisión humana; validar el esquema no garantiza ausencia de spoilers ni derechos de publicación.

**No comitear nunca material privado a este repositorio público, ni siquiera en una rama o PR.** Revisar la propuesta en un entorno privado antes de transferir solo los archivos autorizados. No copiar informes brutos, datos de escenas, hashes, rutas privadas, archivos de juego ni planos con detalles no autorizados. No cambiar una propuesta a approved sin esa revisión. La carpeta dist contiene exclusivamente el sitio y los archivos visuales referenciados; no es una herramienta para redactar datos ya publicados.

## GitHub Pages

El workflow comprueba el esquema, prepara los archivos estáticos y prueba el portal en escritorio/móvil. Para activar el despliegue una vez fusionada la PR:

1. Settings → Pages → Build and deployment → Source: GitHub Actions.
2. Settings → Secrets and variables → Actions → Variables: crear DEVHUB_PAGES_ENABLED con valor true.
3. Ejecutar manualmente DevHub validation and Pages en main, o hacer un push aprobado a main.
4. Comprobar el resultado del job deploy y su URL real.

Sin la variable de activación, la validación sigue funcionando y no se intenta desplegar. La URL prevista es https://jonamarti.github.io/UltimaRondaDevHub/; confirmar en GitHub después de un despliegue correcto.
