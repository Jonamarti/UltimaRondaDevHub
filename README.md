# Última Ronda · DevHub

Portal público del desarrollo de Última Ronda: instalaciones, planos seleccionados, evolución artística y diario de desarrollo. Aplicación estática, sin servidor ni base de datos. No contiene el código del juego ni documentación de producción.

## Ejecutar y validar

Con Node.js 24 y Python 3:

    node --test tests/schema.test.mjs
    node prepare-site.mjs
    python -m http.server 8080 --directory dist

Abrir http://localhost:8080. Para repetir la preparación, borrar únicamente la carpeta generada dist. Las pruebas de navegador de CI emplean Chromium de Playwright.

## Contenido y revisión

La edición inicial data/content.json está intencionadamente vacía (status: unpublished). El portal no muestra números inventados. Una edición aprobada debe cumplir schema.mjs: únicamente métricas agregadas y sus series diarias, textos editoriales, resúmenes de ubicaciones, comparativas históricas de capturas reales de Unity y, opcionalmente, ilustraciones revisadas bajo media/ (PNG/JPEG/WebP/AVIF). No se aceptan borradores, URLs remotas ni campos adicionales. Los textos y las imágenes siguen necesitando revisión humana; validar el esquema no garantiza ausencia de spoilers ni derechos de publicación.

**No comitear nunca material privado a este repositorio público, ni siquiera en una rama o PR.** Revisar la propuesta en un entorno privado antes de transferir solo los archivos autorizados. No copiar informes brutos, datos de escenas, hashes, rutas privadas, archivos de juego ni planos con detalles no autorizados. No cambiar una propuesta a approved sin esa revisión. La carpeta dist contiene exclusivamente el sitio y los archivos visuales referenciados; no es una herramienta para redactar datos ya publicados.

## GitHub Pages

El workflow comprueba el esquema, prepara los archivos estáticos y prueba el portal en escritorio/móvil. En main comprueba mediante la API de GitHub si Pages tiene configurado el origen GitHub Actions. Si todavía no está habilitado, la validación termina correctamente y el despliegue se omite con un aviso. No hace falta ninguna variable adicional ni token de administración.

Para activar el sitio por primera vez (requiere acceso de administración al repositorio):

1. Settings → Pages → Build and deployment → Source: GitHub Actions.
2. En Actions, ejecutar DevHub validation and Pages en main, o hacer un push aprobado a main.
3. Comprobar que el job deploy ha terminado correctamente y abrir su URL.

A partir de entonces, cada push validado a main desplegará automáticamente la edición pública. La URL prevista es https://jonamarti.github.io/UltimaRondaDevHub/. No considerar activa hasta confirmar el despliegue.

Las comparativas de arte (`art_studies`) son pares de capturas reales de Unity, con fecha, ubicación ya publicada, descripción y textos alternativos. No son imágenes conceptuales ni representan necesariamente el estado actual. No copiar catálogos privados o capturas sin revisar. `publicMediaPaths` reúne únicamente los recursos locales referenciados por una edición aprobada.

La procedencia `source_type` se limita a `unity_editor`, `unity_review_build` y `unity_campaign_build`. El portal distingue explícitamente editor, versión independiente de revisión artística y versión de campaña. Ninguna de las tres acredita por sí sola el estado definitivo, la integración de otros cambios ni el rendimiento de juego. La aprobación de cada par sigue siendo independiente de su procedencia.

## Calendario y radar de actividad

Una edición aprobada puede incluir `activity` con el método fijo `game_first_parent_commits`, zona `Europe/Madrid`, clasificación `path_rules_v1` o `path_rules_v2` y días consecutivos entre `from` y `through`. El corte de actividad es independiente del corte editorial `as_of` (catálogo, diario, planos y medios); no se adelanta ese corte ni se inventan puntos de series al sincronizar actividad. El día más reciente puede estar incompleto. Cada día contiene el total, ocho recuentos no exclusivos, recuentos de cobertura y los indicios de intención. El radar utiliza una escala común de 0 a 100 % del total del periodo, nunca porcentaje de finalización. Los días sin actividad se distinguen de los no auditados. Solo se admite el agregado aprobado; no copiar el envoltorio privado, rutas, hashes, commits ni mensajes. La sección queda vacía si no existe actividad aprobada. Las pruebas utilizan exclusivamente ejemplos sintéticos.

La v2 distingue los commits exclusivamente de coordinación (subconjunto de los que no tienen área asignada). No los incorpora al eje técnico. El recuento de rutas desconocidas excluye las rutas de coordinación conocidas. El radar conserva el denominador de todos los commits. No comparar cifras de v1 y v2 como si fuesen cambios de producción.

El selector «Comparar con» superpone el periodo A (día, mes, 7/30 días o histórico) y un periodo B (mes auditado o ventana inmediatamente anterior de igual número de días auditados). Se muestran fechas efectivas, volumen, cobertura, proporciones por eje y diferencias en puntos porcentuales. No se inventan días fuera de cobertura ni porcentajes cuando no hay commits. Ambos perfiles comparten la escala fija de 0–100 %, pero cada uno usa su propio denominador. La línea discontinua identifica el periodo B incluso sin distinguir colores. La comparación solo usa los datos ya aprobados del portal.

## Actividad independiente de AnimSpec

El selector Proyecto muestra dos calendarios y perfiles independientes. `animspec_activity` es opcional, con ámbito exclusivo `animspec_first_parent_commits`, clasificación `animspec_paths_v1`, zona `Europe/Madrid` y fechas de corte propias. Sus siete áreas son `motion`, `engine`, `rigs_data`, `interface`, `tools`, `quality` y `documentation`. Cada día admite solo date, commits, areas, unclassified_commits y commits_with_unclassified_paths; no acepta intenciones ni coordinación del esquema del juego. El calendario es continuo y las áreas no son excluyentes. Si falta el agregado aprobado se muestra un estado sin datos, no ceros ficticios. El perfil usa exclusivamente commits del proyecto y periodo seleccionados, no mide clips ni aprobación ni integración en el juego. Las asociaciones editoriales y las vistas temáticas existentes siguen siendo del juego. La comparación de periodos no cruza proyectos. No importar envoltorios de borrador, informes, rutas, hashes ni mensajes. La aprobación de los datos de AnimSpec es independiente; las pruebas de este soporte solo usan datos sintéticos.

## Navegación temática

La sección Áreas utiliza exclusivamente el histórico aprobado: ocho enlaces directos (`#area-models`, `#area-environments`, `#area-animations`, `#area-narrative`, `#area-audio`, `#area-gameplay`, `#area-interface`, `#area-technical`), filtros por mes o histórico y recuentos por día/mes. Los porcentajes usan todos los commits del periodo como denominador; no se imputan días fuera de cobertura ni porcentajes cuando no hay commits. Las métricas de modelos y materiales son identidades documentadas de la edición completa, no recuentos de commits ni métricas filtradas por mes. Las galerías, planos y diario siguen en sus secciones originales. No se asignan estudios o hitos a áreas mediante palabras clave: la futura asociación editorial requiere metadatos aprobados. No se cambia el contenido publicado ni se duplican recursos visuales.

## Evidencias por área y fecha

Las asociaciones editoriales usan `areas` (lista de claves únicas de las ocho áreas). Los hitos y las ilustraciones de planos etiquetados necesitan además un `id` estable y único dentro de su tipo; las comparativas artísticas reutilizan su `id` existente. Los enlaces `#evidence-milestone-*`, `#evidence-study-*` y `#evidence-plan-*` llevan al elemento público original. El calendario indica las fechas con evidencia y la lista del periodo A respeta el filtro de área; la vista temática muestra el material etiquetado del periodo seleccionado. El histórico completo de un área incluye toda su evidencia aprobada, incluso si queda fuera del intervalo auditado. No se asignan categorías por coincidencias de palabras, no se infiere que una evidencia corresponda a un commit de la misma fecha ni se duplican imágenes. Los elementos sin etiqueta siguen visibles en sus secciones generales. Esta primera asociación se limita a descripciones y recursos ya publicados: seis hitos, dos comparativas y dos planos. No se añade contenido privado ni nuevas capturas.

## Grabaciones históricas

La sección Vídeos admite `video_studies` opcional (hasta 30 estudios, cada uno con fecha, áreas explícitas, título, descripción, procedencia y ubicación publicada opcional). `clips` contiene una revisión (`review`) o dos grabaciones ordenadas (`before`, `after`). Cada clip requiere `path` local MP4/WebM bajo `media/video/`, `poster` local de imagen, `description` y `audio` (`silent`, `non_speech`, `speech`); si hay voz, se exige `captions` con ruta WebVTT local y lengua `es`, `eu` o `en`. La procedencia incluye los tres contextos de Unity y revisiones de Blender o AnimSpec. No usar enlaces externos ni reproducir automáticamente. La preparación limita cada vídeo a 25 MiB, el conjunto a 150 MiB y subtítulos a 256 KiB; son presupuestos iniciales ajustables tras medir la publicación. Solo copia recursos referenciados, y valida cabecera VTT. Antes de publicar, comprobar que el archivo se reproduce, que la descripción/subtítulos son fieles, que no contiene spoilers, marcas no autorizadas ni voces privadas y que su fecha/procedencia está respaldada. Originales completos y hashes permanecen en el archivo privado. Las etiquetas vinculan el vídeo al calendario y áreas sin duplicar archivos. No se publica ninguna grabación con esta PR; el navegador utiliza un WebM sintético generado por ffmpeg exclusivamente en QA.
