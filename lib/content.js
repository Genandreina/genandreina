'use strict';
// Contenido editable (bilingüe) + esquemas que dibujan los formularios del panel.
const { db, J, P } = require('./db');

const T = (es, en) => ({ es, en });
const F = {
  text: (k, l, o = {}) => ({ t: 'text', k, l, ...o }),
  area: (k, l, o = {}) => ({ t: 'area', k, l, ...o }),
  md: (k, l, o = {}) => ({ t: 'md', k, l, ...o }),
  url: (k, l, o = {}) => ({ t: 'url', k, l, ...o }),
  img: (k, l, o = {}) => ({ t: 'img', k, l, ...o }),
  file: (k, l, o = {}) => ({ t: 'file', k, l, ...o }),
  bool: (k, l, o = {}) => ({ t: 'bool', k, l, ...o }),
  num: (k, l, o = {}) => ({ t: 'num', k, l, ...o }),
  sel: (k, l, opts, o = {}) => ({ t: 'sel', k, l, opts, ...o }),
  list: (k, l, of, o = {}) => ({ t: 'list', k, l, of, ...o }),
  tags: (k, l, o = {}) => ({ t: 'tags', k, l, ...o }),
};
const i18n = (f) => ({ ...f, i18n: true });

// ------------------------------------------------------------------ DEFAULTS
const DEFAULTS = {};
const SCHEMAS = {};
const TITLES = {};

DEFAULTS.site = {
  brand: 'GENANDREINA', brand_sub: T('Creative & Social Media Studio', 'Creative & Social Media Studio'),
  tagline: T('Contenido con intención. Estrategia con personalidad.', 'Content with intent. Strategy with personality.'),
  logo: '', favicon: '', owner_photo: '',
  contact: { whatsapp: '34603029413', email: 'genesisgonzalezm7@gmail.com', phone_display: '+34 603 02 94 13', hours: T('Lunes a viernes, 10:00–16:00 (hora de Canarias).', 'Monday to Friday, 10:00–16:00 (Canary Islands time).'), location: T('Tenerife, Islas Canarias (sur de la isla)', 'Tenerife, Canary Islands (south of the island)') },
  socials: { instagram: '', tiktok: '', linkedin: '', behance: '' },
  whatsapp_message: T('Hola, Génesis. Me gustaría información sobre vuestros servicios.', 'Hi Génesis, I would like some information about your services.'),
  floating_whatsapp: true,
  categories: [
    { id: 'ugc', name: T('UGC', 'UGC') }, { id: 'video', name: T('Edición de vídeos', 'Video editing') },
    { id: 'community', name: T('Community management', 'Community management') }, { id: 'design', name: T('Diseño gráfico', 'Graphic design') },
    { id: 'strategy', name: T('Estrategia digital', 'Digital strategy') }, { id: 'photo', name: T('Fotografía', 'Photography') },
    { id: 'storytelling', name: T('Storytelling', 'Storytelling') }, { id: 'production', name: T('Producción audiovisual', 'Audiovisual production') },
    { id: 'campaigns', name: T('Campañas creativas', 'Creative campaigns') }, { id: 'before-after', name: T('Antes y después', 'Before & after') },
  ],
  sections: { testimonials: true, blog: true, resources: true, mediakit: true },
  legal: { owner_name: 'Génesis González', nif: '', address: '', registry: '', phone: '+34 603 02 94 13' },
  gsc_verification: '', analytics_note: '',
};
TITLES.site = T('Datos generales, contacto y redes', 'General data, contact and social');
SCHEMAS.site = [
  F.text('brand', 'Nombre de marca'), i18n(F.text('brand_sub', 'Subtítulo de marca')),
  i18n(F.text('tagline', 'Eslogan principal')), F.img('logo', 'Logotipo (opcional; si está vacío se usa el monograma GG)'),
  F.img('favicon', 'Icono de pestaña (opcional)'),
  { t: 'group', k: 'contact', l: 'Datos de contacto', f: [F.text('whatsapp', 'WhatsApp (solo números con prefijo, ej. 34603029413)'), F.text('email', 'Correo electrónico público'), F.text('phone_display', 'Teléfono tal como se muestra'), i18n(F.area('hours', 'Horario de atención')), i18n(F.text('location', 'Ubicación'))] },
  { t: 'group', k: 'socials', l: 'Redes sociales (deja vacío lo que no uses: no se mostrará)', f: [F.url('instagram', 'Instagram'), F.url('tiktok', 'TikTok'), F.url('linkedin', 'LinkedIn'), F.url('behance', 'Behance')] },
  i18n(F.area('whatsapp_message', 'Mensaje inicial del botón flotante de WhatsApp')),
  F.bool('floating_whatsapp', 'Mostrar botón flotante de WhatsApp'),
  F.list('categories', 'Categorías del portafolio', [F.text('id', 'Identificador (sin espacios)'), i18n(F.text('name', 'Nombre'))], { itemLabel: 'name' }),
  { t: 'group', k: 'sections', l: 'Secciones activas (si una está vacía, no se muestra aunque esté activa)', f: [F.bool('testimonials', 'Testimonios'), F.bool('blog', 'Blog'), F.bool('resources', 'Recursos'), F.bool('mediakit', 'Media kit')] },
  { t: 'group', k: 'legal', l: 'Datos legales (necesarios antes del lanzamiento comercial)', f: [F.text('owner_name', 'Titular'), F.text('nif', 'NIF/NIE'), F.text('address', 'Domicilio'), F.text('registry', 'Datos registrales / alta de autónoma (si aplica)'), F.text('phone', 'Teléfono legal')] },
  F.text('gsc_verification', 'Código de verificación de Google Search Console (solo el valor de content="…")'),
];

DEFAULTS.home = {
  eyebrow: T('Creative & Social Media Studio · Tenerife', 'Creative & Social Media Studio · Tenerife'),
  title: T('Contenido con intención. Estrategia con personalidad.', 'Content with intent. Strategy with personality.'),
  lead: T('Estudio creativo de Génesis González: periodista, creadora de contenido y estratega digital. Creo contenido y gestiono redes sociales para marcas que quieren comunicar con criterio.', 'Creative studio of Génesis González: journalist, content creator and digital strategist. I create content and manage social media for brands that want to communicate with judgement.'),
  cta_primary: T('Agenda tu valoración gratuita', 'Book your free assessment'), cta_secondary: T('Ver servicios', 'See services'),
  hero_image: '', video: '', video_title: T('Conoce el estudio', 'Meet the studio'),
  values_title: T('Una forma de trabajar cercana y con criterio', 'A close, considered way of working'),
  values: [
    { title: T('Mirada de periodista', 'A journalist’s eye'), text: T('Investigar, entender y contar bien: la base de cada pieza de contenido.', 'Research, understand and tell well: the basis of every piece of content.') },
    { title: T('Estrategia antes que publicación', 'Strategy before posting'), text: T('Cada contenido responde a un objetivo, a un público y a un mensaje.', 'Every piece of content answers to a goal, an audience and a message.') },
    { title: T('Trato directo', 'Direct contact'), text: T('Hablas con la persona que crea, graba y gestiona tu contenido.', 'You talk to the person who creates, films and manages your content.') },
  ],
  show_process: true, show_faq: true, show_featured_projects: true,
  final_title: T('Hablemos de tu proyecto', 'Let’s talk about your project'),
  final_text: T('La primera valoración es gratuita y dura 30 minutos. Cuéntame qué necesitas y vemos juntas cómo ayudarte.', 'The first assessment is free and lasts 30 minutes. Tell me what you need and we will see how I can help.'),
};
TITLES.home = T('Página de inicio', 'Home page');
SCHEMAS.home = [
  i18n(F.text('eyebrow', 'Texto superior')), i18n(F.text('title', 'Título principal')), i18n(F.area('lead', 'Presentación')),
  i18n(F.text('cta_primary', 'Botón principal')), i18n(F.text('cta_secondary', 'Botón secundario')),
  F.img('hero_image', 'Fotografía profesional del inicio'), F.file('video', 'Vídeo de presentación (archivo subido o enlace de YouTube/Vimeo)'), i18n(F.text('video_title', 'Título del vídeo')),
  i18n(F.text('values_title', 'Título de propuesta de valor')),
  F.list('values', 'Propuesta de valor', [i18n(F.text('title', 'Título')), i18n(F.area('text', 'Texto'))], { itemLabel: 'title' }),
  F.bool('show_featured_projects', 'Mostrar proyectos destacados (solo si hay)'), F.bool('show_process', 'Mostrar metodología'), F.bool('show_faq', 'Mostrar preguntas frecuentes'),
  i18n(F.text('final_title', 'Cierre: título')), i18n(F.area('final_text', 'Cierre: texto')),
];

DEFAULTS.about = {
  title: T('Génesis González', 'Génesis González'),
  subtitle: T('Periodista, creadora de contenido y estratega digital', 'Journalist, content creator and digital strategist'),
  photo: '', video: '',
  bio: T('Soy licenciada en Comunicación Social, periodista, creadora de contenido, creativa UGC, community manager y estratega digital. Combino la mirada del periodismo con la creatividad del contenido para ayudar a marcas y negocios a comunicar con intención y con personalidad.\n\nTrabajo desde Tenerife con clientes locales, nacionales e internacionales.', 'I hold a degree in Social Communication and work as a journalist, content creator, UGC creative, community manager and digital strategist. I combine the journalist’s eye with the creativity of content to help brands and businesses communicate with intent and personality.\n\nI work from Tenerife with local, national and international clients.'),
  education: [], career: [], experience: [],
  skills: [{ text: T('Creación de contenido UGC', 'UGC content creation') }, { text: T('Community management', 'Community management') }, { text: T('Estrategia digital', 'Digital strategy') }, { text: T('Edición de vídeo', 'Video editing') }, { text: T('Redacción y guiones', 'Copywriting and scripts') }, { text: T('Storytelling', 'Storytelling') }],
  specialties: [{ text: T('Redes sociales para marcas y negocios', 'Social media for brands and businesses') }, { text: T('Contenido en vídeo corto (Reels y TikTok)', 'Short-form video (Reels and TikTok)') }, { text: T('Estrategia y calendario editorial', 'Editorial strategy and calendar') }],
  values: [{ title: T('Intención', 'Intent'), text: T('Cada pieza tiene un motivo y un objetivo.', 'Every piece has a reason and a goal.') }, { title: T('Claridad', 'Clarity'), text: T('Comunicación directa, sin jerga innecesaria.', 'Direct communication, no needless jargon.') }, { title: T('Personalidad', 'Personality'), text: T('Contenido que suena a tu marca, no a una plantilla.', 'Content that sounds like your brand, not a template.') }],
  philosophy: T('Creo que el buen contenido nace de entender primero a la marca y a su público. La estrategia ordena; la creatividad hace que se recuerde.', 'I believe good content starts with understanding the brand and its audience first. Strategy gives order; creativity makes it memorable.'),
  tools: [],
};
TITLES.about = T('Sobre mí', 'About me');
SCHEMAS.about = [
  i18n(F.text('title', 'Título')), i18n(F.text('subtitle', 'Subtítulo')), F.img('photo', 'Fotografía profesional'), F.file('video', 'Vídeo de presentación'),
  i18n(F.md('bio', 'Biografía')),
  F.list('education', 'Formación académica', [i18n(F.text('title', 'Título / estudio')), i18n(F.text('place', 'Centro')), F.text('year', 'Año o periodo')], { itemLabel: 'title' }),
  F.list('career', 'Trayectoria como periodista', [i18n(F.text('title', 'Puesto / medio')), i18n(F.text('place', 'Lugar')), F.text('year', 'Periodo'), i18n(F.area('text', 'Descripción'))], { itemLabel: 'title' }),
  F.list('experience', 'Experiencia profesional', [i18n(F.text('title', 'Puesto / proyecto')), i18n(F.text('place', 'Empresa')), F.text('year', 'Periodo'), i18n(F.area('text', 'Descripción'))], { itemLabel: 'title' }),
  F.list('skills', 'Habilidades creativas', [i18n(F.text('text', 'Habilidad'))], { itemLabel: 'text' }),
  F.list('specialties', 'Especialidades', [i18n(F.text('text', 'Especialidad'))], { itemLabel: 'text' }),
  F.list('values', 'Valores', [i18n(F.text('title', 'Valor')), i18n(F.area('text', 'Descripción'))], { itemLabel: 'title' }),
  i18n(F.area('philosophy', 'Filosofía de trabajo')),
  F.list('tools', 'Herramientas utilizadas', [F.text('name', 'Herramienta')], { itemLabel: 'name' }),
];

const svc = (id, es, en) => ({ id, slug: id, visible: true, ...{ title: T(es.title, en.title), summary: T(es.summary, en.summary), includes: es.includes.map((x, i) => ({ text: T(x, en.includes[i]) })), audience: T(es.audience, en.audience), how: T(es.how, en.how), solves: T(es.solves, en.solves) } });
DEFAULTS.services = {
  intro: T('Servicios de contenido y comunicación digital, pensados para marcas y negocios que quieren una presencia cuidada y coherente.', 'Content and digital communication services for brands and businesses that want a careful, consistent presence.'),
  items: [
    svc('ugc', { title: 'Creación de contenido UGC', summary: 'Vídeos con apariencia real y cercana para que tu marca conecte con su público.', includes: ['Vídeos para marcas', 'Demostraciones de productos', 'Unboxing', 'Storytelling', 'Contenido lifestyle', 'Vídeos publicitarios', 'Contenido orgánico'], audience: 'Marcas, tiendas y emprendimientos que necesitan contenido auténtico para redes, anuncios o web.', how: 'Definimos el objetivo y el mensaje, acordamos el guion, grabo y edito el contenido y lo entrego en los formatos que necesites, con una ronda de revisión acordada en la propuesta.', solves: 'Falta de contenido propio, contenido poco natural o dificultad para mostrar el producto en uso.' },
         { title: 'UGC content creation', summary: 'Real, relatable videos so your brand connects with its audience.', includes: ['Videos for brands', 'Product demonstrations', 'Unboxing', 'Storytelling', 'Lifestyle content', 'Advertising videos', 'Organic content'], audience: 'Brands, shops and start-ups that need authentic content for social media, ads or their website.', how: 'We define the goal and message, agree the script, I film and edit the content and deliver it in the formats you need, with a revision round agreed in the proposal.', solves: 'Lack of own content, content that feels unnatural, or difficulty showing the product in use.' }),
    svc('community-management', { title: 'Community management', summary: 'Gestión cuidada de tus redes sociales y de tu comunidad.', includes: ['Gestión de redes sociales', 'Programación de contenidos', 'Gestión de comunidad', 'Seguimiento de comentarios', 'Análisis de rendimiento', 'Optimización de perfiles'], audience: 'Negocios que quieren presencia constante en redes sin ocuparse del día a día.', how: 'Partimos de una estrategia y un calendario editorial; programo, publico, respondo a la comunidad y reviso el rendimiento para ajustar.', solves: 'Falta de tiempo, publicaciones irregulares, comunidad sin atender o perfiles sin una imagen clara.' },
         { title: 'Community management', summary: 'Careful management of your social networks and your community.', includes: ['Social media management', 'Content scheduling', 'Community management', 'Comment monitoring', 'Performance analysis', 'Profile optimisation'], audience: 'Businesses that want a steady social presence without handling the day to day.', how: 'We start from a strategy and an editorial calendar; I schedule, publish, engage with the community and review performance to adjust.', solves: 'Lack of time, irregular posting, unattended community or profiles without a clear image.' }),
    svc('estrategia-digital', { title: 'Estrategia digital', summary: 'Un plan claro para saber qué comunicar, a quién y cómo.', includes: ['Auditorías', 'Análisis de competencia', 'Definición del público objetivo', 'Pilares de contenido', 'Calendario editorial', 'Estrategias de crecimiento', 'Seguimiento de objetivos'], audience: 'Marcas que empiezan, que quieren reordenar su comunicación o que no saben por dónde seguir.', how: 'Analizo tu situación y tu competencia, defino público, objetivos y pilares, y te entrego un plan y un calendario con indicadores de seguimiento.', solves: 'Publicar sin rumbo, mensajes poco definidos o ausencia de objetivos medibles.' },
         { title: 'Digital strategy', summary: 'A clear plan for what to say, to whom and how.', includes: ['Audits', 'Competitor analysis', 'Target audience definition', 'Content pillars', 'Editorial calendar', 'Growth strategies', 'Goal tracking'], audience: 'Brands that are starting out, want to reorganise their communication or do not know where to go next.', how: 'I analyse your situation and competitors, define audience, goals and pillars, and deliver a plan and calendar with tracking indicators.', solves: 'Posting without direction, undefined messages or no measurable goals.' }),
    svc('produccion-audiovisual', { title: 'Producción audiovisual', summary: 'Grabación y edición de vídeo y fotografía para redes y marca.', includes: ['Grabación', 'Edición de vídeos', 'Reels', 'TikToks', 'Entrevistas', 'Vídeos corporativos', 'Fotografía de producto'], audience: 'Negocios, restaurantes, marcas personales y empresas que necesitan material audiovisual propio.', how: 'Preparamos una pauta de producción con responsabilidades de ambas partes; grabo en la ubicación acordada y edito el material para su publicación.', solves: 'Falta de material audiovisual de calidad o de tiempo para producirlo.' },
         { title: 'Audiovisual production', summary: 'Video and photo shooting and editing for social media and branding.', includes: ['Filming', 'Video editing', 'Reels', 'TikToks', 'Interviews', 'Corporate videos', 'Product photography'], audience: 'Businesses, restaurants, personal brands and companies that need their own audiovisual material.', how: 'We prepare a production brief with both parties’ responsibilities; I film at the agreed location and edit the material for publication.', solves: 'Lack of quality audiovisual material or of time to produce it.' }),
    svc('servicios-adicionales', { title: 'Servicios adicionales', summary: 'Apoyos puntuales para completar tu comunicación.', includes: ['Diseño de contenidos digitales', 'Redacción', 'Guiones', 'Storytelling', 'Cobertura de eventos', 'Consultorías', 'Gestión de campañas publicitarias', 'Auditorías independientes'], audience: 'Quien necesita un servicio concreto sin contratar un plan mensual.', how: 'Se define el alcance en una propuesta específica y se entrega en los plazos acordados.', solves: 'Necesidades puntuales: un guion, una auditoría, un evento o una campaña concreta.' },
         { title: 'Additional services', summary: 'One-off support to complete your communication.', includes: ['Digital content design', 'Copywriting', 'Scripts', 'Storytelling', 'Event coverage', 'Consulting', 'Ad campaign management', 'Independent audits'], audience: 'Anyone who needs a specific service without a monthly plan.', how: 'The scope is defined in a specific proposal and delivered within the agreed timeframes.', solves: 'One-off needs: a script, an audit, an event or a specific campaign.' }),
  ],
};
TITLES.services = T('Servicios', 'Services');
SCHEMAS.services = [
  i18n(F.area('intro', 'Introducción')),
  F.list('items', 'Servicios', [F.text('slug', 'URL (sin espacios ni tildes)'), F.bool('visible', 'Visible'), i18n(F.text('title', 'Nombre')), i18n(F.area('summary', 'Resumen')),
    F.list('includes', 'Qué incluye', [i18n(F.text('text', 'Elemento'))], { itemLabel: 'text' }), i18n(F.area('audience', 'A quién va dirigido')), i18n(F.area('how', 'Cómo se desarrolla')), i18n(F.area('solves', 'Qué necesidades resuelve'))], { itemLabel: 'title' }),
];

const feat = (rows) => rows.map(([es, en, v]) => ({ label: T(es, en), value: T(v, v === '✓' || v === '—' ? v : v) }));
const R = (es, en, vals) => [es, en, vals];
const planRows = {
  e: [R('Redes sociales gestionadas', 'Managed social networks', '1'), R('Publicaciones mensuales', 'Monthly posts', '8'), R('De ellas, reels', 'Of which, reels', '4'), R('Historias', 'Stories', '8'), R('Jornadas de grabación', 'Filming sessions', '1'), R('Reuniones mensuales', 'Monthly meetings', '1'), R('Estrategia de contenido', 'Content strategy', 'Estrategia de contenido'), R('Calendario editorial', 'Editorial calendar', '✓'), R('Guiones', 'Scripts', '✓'), R('Edición', 'Editing', '✓'), R('Gestión de comunidad', 'Community management', '—'), R('Análisis de competencia', 'Competitor analysis', '—'), R('Producción audiovisual', 'Audiovisual production', '—'), R('Seguimiento y optimización', 'Follow-up and optimisation', '—'), R('Informe de rendimiento', 'Performance report', 'Básico')],
  p: [R('Redes sociales gestionadas', 'Managed social networks', '2'), R('Publicaciones mensuales', 'Monthly posts', '12'), R('De ellas, reels', 'Of which, reels', '8'), R('Historias', 'Stories', '16'), R('Jornadas de grabación', 'Filming sessions', '2'), R('Reuniones mensuales', 'Monthly meetings', '2'), R('Estrategia de contenido', 'Content strategy', 'Personalizada'), R('Calendario editorial', 'Editorial calendar', '✓'), R('Guiones', 'Scripts', '✓'), R('Edición', 'Editing', '✓'), R('Gestión de comunidad', 'Community management', '✓'), R('Análisis de competencia', 'Competitor analysis', '✓'), R('Producción audiovisual', 'Audiovisual production', '—'), R('Seguimiento y optimización', 'Follow-up and optimisation', '✓'), R('Informe de rendimiento', 'Performance report', 'Detallado')],
  r: [R('Redes sociales gestionadas', 'Managed social networks', '3'), R('Publicaciones mensuales', 'Monthly posts', '20'), R('De ellas, reels', 'Of which, reels', '12'), R('Historias', 'Stories', '24'), R('Jornadas de grabación', 'Filming sessions', '4'), R('Reuniones mensuales', 'Monthly meetings', '4'), R('Estrategia de contenido', 'Content strategy', 'Integral'), R('Calendario editorial', 'Editorial calendar', '✓'), R('Guiones', 'Scripts', '✓'), R('Edición', 'Editing', '✓'), R('Gestión de comunidad', 'Community management', '✓'), R('Análisis de competencia', 'Competitor analysis', '✓'), R('Producción audiovisual', 'Audiovisual production', '✓'), R('Seguimiento y optimización', 'Follow-up and optimisation', 'Continua'), R('Informe de rendimiento', 'Performance report', 'Avanzado')],
};
const EN_VAL = { 'Estrategia de contenido': 'Content strategy', Personalizada: 'Personalised', Integral: 'Integral', Básico: 'Basic', Detallado: 'Detailed', Avanzado: 'Advanced', Continua: 'Continuous' };
const mkFeat = (rows) => rows.map(([es, en, v]) => ({ label: T(es, en), value: T(v, EN_VAL[v] || v) }));
DEFAULTS.plans = {
  intro: T('Tres paquetes mensuales de contenido y gestión de redes. Cada proyecto se ajusta tras la valoración gratuita.', 'Three monthly packages for content and social media management. Each project is tailored after the free assessment.'),
  note_title: T('Se acuerda por separado', 'Agreed separately'),
  note: T('La inversión publicitaria, los derechos de uso y los desplazamientos adicionales no están incluidos y se acuerdan por separado.', 'Ad spend, usage rights and additional travel are not included and are agreed separately.'),
  cta_text: T('Solicitar información', 'Request information'),
  plans: [
    { id: 'essential', visible: true, highlight: false, name: T('Essential', 'Essential'), tagline: T('Para empezar con orden y constancia en una red social.', 'To start with order and consistency on one social network.'), price: '', show_price: false, promo: T('', ''), features: mkFeat(planRows.e) },
    { id: 'professional', visible: true, highlight: true, name: T('Professional', 'Professional'), tagline: T('Para marcas que necesitan presencia activa y comunidad atendida.', 'For brands that need an active presence and an attended community.'), price: '', show_price: false, promo: T('', ''), features: mkFeat(planRows.p) },
    { id: 'premium', visible: true, highlight: false, name: T('Premium', 'Premium'), tagline: T('Para una estrategia integral con producción audiovisual continua.', 'For an integral strategy with continuous audiovisual production.'), price: '', show_price: false, promo: T('', ''), features: mkFeat(planRows.r) },
  ],
  addons_title: T('Servicios independientes y adicionales', 'Independent and additional services'),
  addons: [
    { title: T('Diseño de contenidos digitales', 'Digital content design'), text: T('Piezas gráficas para redes y web.', 'Graphic pieces for social media and web.'), price: '', show_price: false },
    { title: T('Redacción y guiones', 'Copywriting and scripts'), text: T('Textos, guiones y storytelling para tu marca.', 'Texts, scripts and storytelling for your brand.'), price: '', show_price: false },
    { title: T('Cobertura de eventos', 'Event coverage'), text: T('Foto y vídeo de tus eventos.', 'Photo and video of your events.'), price: '', show_price: false },
    { title: T('Consultorías y auditorías independientes', 'Consulting and independent audits'), text: T('Revisión y recomendaciones sin plan mensual.', 'Review and recommendations without a monthly plan.'), price: '', show_price: false },
    { title: T('Gestión de campañas publicitarias', 'Ad campaign management'), text: T('Planificación y seguimiento de campañas (la inversión publicitaria se acuerda por separado).', 'Planning and monitoring of campaigns (ad spend is agreed separately).'), price: '', show_price: false },
  ],
};
TITLES.plans = T('Planes y paquetes', 'Plans and packages');
SCHEMAS.plans = [
  i18n(F.area('intro', 'Introducción')), i18n(F.text('cta_text', 'Texto del botón de cada plan')), i18n(F.text('note_title', 'Título de la nota')), i18n(F.area('note', 'Nota (publicidad, derechos de uso, desplazamientos)')),
  F.list('plans', 'Paquetes (puedes crear, ordenar y eliminar)', [F.text('id', 'Identificador'), F.bool('visible', 'Visible'), F.bool('highlight', 'Destacar'), i18n(F.text('name', 'Nombre')), i18n(F.area('tagline', 'Descripción corta')),
    F.text('price', 'Precio (ej. 350 €/mes) — déjalo vacío si no hay'), F.bool('show_price', 'Mostrar este precio en la web'), i18n(F.text('promo', 'Promoción u oferta (opcional)')),
    F.list('features', 'Características', [i18n(F.text('label', 'Concepto')), i18n(F.text('value', 'Valor (número, texto, ✓ o —)'))], { itemLabel: 'label' })], { itemLabel: 'name' }),
  i18n(F.text('addons_title', 'Título de servicios independientes')),
  F.list('addons', 'Servicios independientes y adicionales', [i18n(F.text('title', 'Nombre')), i18n(F.area('text', 'Descripción')), F.text('price', 'Precio (opcional)'), F.bool('show_price', 'Mostrar precio')], { itemLabel: 'title' }),
];

const steps = [
  ['Valoración inicial gratuita', 'Free initial assessment', 'Una conversación de 30 minutos para conocer tu proyecto.', 'A 30-minute conversation to get to know your project.'],
  ['Conocimiento de la empresa', 'Getting to know the company', 'Entiendo tu marca, tu producto y tu forma de comunicar.', 'I learn about your brand, product and way of communicating.'],
  ['Análisis de necesidades', 'Needs analysis', 'Identifico qué necesitas y qué prioridades tienes.', 'I identify what you need and your priorities.'],
  ['Presentación de propuesta', 'Proposal', 'Te presento una propuesta clara, con alcance y condiciones.', 'I present a clear proposal with scope and terms.'],
  ['Contratación', 'Agreement', 'Formalizamos la colaboración.', 'We formalise the collaboration.'],
  ['Desarrollo de estrategia', 'Strategy development', 'Definimos público, objetivos y pilares de contenido.', 'We define audience, goals and content pillars.'],
  ['Planificación', 'Planning', 'Calendario editorial y de grabaciones.', 'Editorial and filming calendar.'],
  ['Producción', 'Production', 'Guiones, grabación y edición.', 'Scripts, filming and editing.'],
  ['Revisión y aprobación', 'Review and approval', 'Revisas el contenido y lo aprobamos juntas.', 'You review the content and we approve it together.'],
  ['Publicación', 'Publishing', 'Programación y publicación en tus redes.', 'Scheduling and publishing on your channels.'],
  ['Análisis de resultados', 'Results analysis', 'Revisamos el rendimiento y ajustamos.', 'We review performance and adjust.'],
];
DEFAULTS.process = { title: T('Cómo trabajamos', 'How we work'), intro: T('Un proceso claro, de la primera conversación al análisis de resultados.', 'A clear process, from the first conversation to results analysis.'), steps: steps.map(([a, b, c, d]) => ({ title: T(a, b), text: T(c, d) })) };
TITLES.process = T('Metodología de trabajo', 'Working method');
SCHEMAS.process = [i18n(F.text('title', 'Título')), i18n(F.area('intro', 'Introducción')), F.list('steps', 'Pasos', [i18n(F.text('title', 'Título')), i18n(F.area('text', 'Texto'))], { itemLabel: 'title' })];

const qa = (g, q, a, q2, a2) => ({ group: g, q: T(q, q2), a: T(a, a2) });
DEFAULTS.faq = {
  title: T('Preguntas frecuentes', 'Frequently asked questions'),
  items: [
    qa('Contratación', '¿Cómo empiezo a trabajar contigo?', 'Solicita una valoración gratuita de 30 minutos desde la página de Agenda. Tras la reunión te presento una propuesta; si te encaja, formalizamos la colaboración.', 'How do I start working with you?', 'Request a free 30-minute assessment from the Booking page. After the meeting I present a proposal; if it suits you, we formalise the collaboration.'),
    qa('Valoración gratuita', '¿La primera valoración es gratuita?', 'Sí. La primera valoración es gratuita y dura 30 minutos, por videollamada o de forma presencial en el sur de Tenerife. Las consultas posteriores pueden ser gratuitas o de pago, según el caso.', 'Is the first assessment free?', 'Yes. The first assessment is free and lasts 30 minutes, by video call or in person in the south of Tenerife. Later consultations may be free or paid depending on the case.'),
    qa('Planes', '¿Qué diferencia hay entre los planes?', 'Cambian el número de redes, publicaciones, reels, historias, jornadas de grabación y reuniones, así como el nivel de estrategia y de informes. Puedes ver la comparativa en la página de Planes y ajustarlo conmigo.', 'What is the difference between the plans?', 'They differ in the number of networks, posts, reels, stories, filming sessions and meetings, as well as the level of strategy and reporting. See the comparison on the Plans page; we can adjust it together.'),
    qa('Precios', '¿Cuánto cuesta?', 'Por ahora no publico precios: cada proyecto se presenta con una propuesta personalizada tras la valoración gratuita.', 'How much does it cost?', 'For now I do not publish prices: each project gets a personalised proposal after the free assessment.'),
    qa('Grabaciones', '¿Cómo son las jornadas de grabación?', 'Preparamos una pauta de producción con lo que aporta cada parte (ubicación, materiales, equipo) y con el guion. Yo llevo el equipo de grabación y me encargo de grabar y editar.', 'What are the filming sessions like?', 'We prepare a production brief with what each side provides (location, materials, team) and the script. I bring the filming equipment and handle filming and editing.'),
    qa('Desplazamientos', '¿Te desplazas a mi negocio?', 'Trabajo desde el sur de Tenerife. Las reuniones presenciales de valoración se hacen en Los Cristianos, La Camella o Valle San Lorenzo. Los desplazamientos adicionales para producción se acuerdan por separado.', 'Do you travel to my business?', 'I work from the south of Tenerife. In-person assessment meetings take place in Los Cristianos, La Camella or Valle San Lorenzo. Additional travel for production is agreed separately.'),
    qa('Entregas', '¿Cuáles son los plazos de entrega?', 'Los plazos se concretan en la propuesta según el alcance de cada proyecto.', 'What are the delivery times?', 'Delivery times are set out in the proposal according to the scope of each project.'),
    qa('Revisiones', '¿Puedo pedir cambios?', 'Sí. El contenido pasa por una fase de revisión y aprobación antes de publicarse. El número de rondas de revisión se indica en la propuesta.', 'Can I ask for changes?', 'Yes. Content goes through a review and approval stage before publishing. The number of revision rounds is stated in the proposal.'),
    qa('Derechos de uso', '¿Qué pasa con los derechos de uso del contenido?', 'Los derechos de uso (por ejemplo, para publicidad de pago) se acuerdan por separado y por escrito.', 'What about the usage rights of the content?', 'Usage rights (for example for paid advertising) are agreed separately and in writing.'),
    qa('Cancelaciones', '¿Cómo cancelo o cambio una cita?', 'Escríbeme por WhatsApp o correo indicando tu referencia. Consulta la política de cancelación para más detalles.', 'How do I cancel or change an appointment?', 'Write to me by WhatsApp or email with your reference. See the cancellation policy for details.'),
    qa('Formas de pago', '¿Cómo se paga?', 'Las formas y plazos de pago se acuerdan en la propuesta o contrato de cada proyecto.', 'How is payment made?', 'Payment methods and terms are agreed in each project’s proposal or contract.'),
  ],
};
TITLES.faq = T('Preguntas frecuentes', 'FAQ');
SCHEMAS.faq = [i18n(F.text('title', 'Título')), F.list('items', 'Preguntas', [F.text('group', 'Tema'), i18n(F.text('q', 'Pregunta')), i18n(F.area('a', 'Respuesta'))], { itemLabel: 'q' })];

DEFAULTS.testimonials = { title: T('Testimonios', 'Testimonials'), intro: T('Lo que dicen quienes han trabajado conmigo.', 'What people who have worked with me say.'), items: [] };
TITLES.testimonials = T('Testimonios', 'Testimonials');
SCHEMAS.testimonials = [i18n(F.text('title', 'Título')), i18n(F.area('intro', 'Introducción')), F.list('items', 'Testimonios reales (si no hay ninguno, la sección se oculta)', [F.bool('visible', 'Publicado'), F.text('name', 'Nombre'), F.text('company', 'Empresa'), i18n(F.text('service', 'Servicio contratado')), F.img('photo', 'Fotografía (solo con autorización)'), i18n(F.area('text', 'Comentario'))], { itemLabel: 'name' })];

DEFAULTS.mediakit = {
  title: T('Media kit', 'Media kit'), intro: T('Resumen profesional de GENANDREINA para marcas, medios y colaboradores.', 'Professional overview of GENANDREINA for brands, media and collaborators.'),
  about: T('GENANDREINA es el estudio creativo y de redes sociales de Génesis González, licenciada en Comunicación Social, periodista y estratega digital, con base en Tenerife.', 'GENANDREINA is the creative and social media studio of Génesis González, a journalist and digital strategist with a degree in Social Communication, based in Tenerife.'),
  offer: [{ text: T('Creación de contenido UGC', 'UGC content creation') }, { text: T('Community management', 'Community management') }, { text: T('Estrategia digital', 'Digital strategy') }, { text: T('Producción audiovisual', 'Audiovisual production') }],
  file: '', file_label: T('Descargar media kit (PDF)', 'Download media kit (PDF)'), facts: [],
};
TITLES.mediakit = T('Media kit', 'Media kit');
SCHEMAS.mediakit = [i18n(F.text('title', 'Título')), i18n(F.area('intro', 'Introducción')), i18n(F.md('about', 'Presentación')), F.list('offer', 'Qué ofrezco', [i18n(F.text('text', 'Elemento'))], { itemLabel: 'text' }), F.list('facts', 'Datos (solo datos reales y verificables)', [i18n(F.text('label', 'Concepto')), i18n(F.text('value', 'Valor'))], { itemLabel: 'label' }), F.file('file', 'Archivo del media kit (PDF)'), i18n(F.text('file_label', 'Texto del botón de descarga'))];

DEFAULTS.resources = { title: T('Recursos', 'Resources'), intro: T('Materiales descargables para tu comunicación.', 'Downloadable materials for your communication.'), items: [] };
TITLES.resources = T('Recursos descargables', 'Downloadable resources');
SCHEMAS.resources = [i18n(F.text('title', 'Título')), i18n(F.area('intro', 'Introducción')), F.list('items', 'Recursos', [F.bool('visible', 'Visible'), i18n(F.text('title', 'Título')), i18n(F.area('text', 'Descripción')), F.file('file', 'Archivo'), F.img('cover', 'Portada')], { itemLabel: 'title' })];

DEFAULTS.seo = {
  pages: {
    home: { title: T('GENANDREINA — Contenido, UGC y redes sociales en Tenerife', 'GENANDREINA — Content, UGC and social media in Tenerife'), desc: T('Estudio creativo de Génesis González: UGC, community management, estrategia digital y producción audiovisual en Tenerife, para clientes de toda España y el mundo.', 'Creative studio by Génesis González: UGC, community management, digital strategy and audiovisual production in Tenerife, for clients across Spain and worldwide.') },
    about: { title: T('Sobre Génesis González — Periodista y estratega digital', 'About Génesis González — Journalist and digital strategist'), desc: T('Licenciada en Comunicación Social, periodista, creadora de contenido y community manager en Tenerife.', 'Journalist, content creator and community manager with a degree in Social Communication, based in Tenerife.') },
    portfolio: { title: T('Portafolio — GENANDREINA', 'Portfolio — GENANDREINA'), desc: T('Proyectos de UGC, vídeo, community management, diseño y estrategia digital.', 'UGC, video, community management, design and digital strategy projects.') },
    services: { title: T('Servicios de UGC, redes sociales y estrategia digital en Tenerife', 'UGC, social media and digital strategy services in Tenerife'), desc: T('Creación de contenido UGC, community management, estrategia digital y producción audiovisual.', 'UGC content creation, community management, digital strategy and audiovisual production.') },
    plans: { title: T('Planes mensuales de redes sociales — GENANDREINA', 'Monthly social media plans — GENANDREINA'), desc: T('Compara los planes Essential, Professional y Premium de gestión de contenido y redes.', 'Compare the Essential, Professional and Premium content and social media plans.') },
    booking: { title: T('Agenda una valoración gratuita — GENANDREINA', 'Book a free assessment — GENANDREINA'), desc: T('Reserva 30 minutos por videollamada o presencial en el sur de Tenerife.', 'Book 30 minutes by video call or in person in the south of Tenerife.') },
    contact: { title: T('Contacto — GENANDREINA', 'Contact — GENANDREINA'), desc: T('Escríbeme por WhatsApp, correo o formulario.', 'Write to me by WhatsApp, email or form.') },
    blog: { title: T('Blog — Marketing digital y contenido', 'Blog — Digital marketing and content'), desc: T('Artículos sobre contenido, UGC, redes sociales y estrategia digital.', 'Articles on content, UGC, social media and digital strategy.') },
    resources: { title: T('Recursos — GENANDREINA', 'Resources — GENANDREINA'), desc: T('Recursos descargables para tu comunicación.', 'Downloadable resources for your communication.') },
    faq: { title: T('Preguntas frecuentes — GENANDREINA', 'FAQ — GENANDREINA'), desc: T('Dudas sobre contratación, planes, grabaciones, derechos de uso y valoraciones gratuitas.', 'Questions about hiring, plans, filming, usage rights and free assessments.') },
    testimonials: { title: T('Testimonios — GENANDREINA', 'Testimonials — GENANDREINA'), desc: T('Opiniones de clientes.', 'Client reviews.') },
    mediakit: { title: T('Media kit — GENANDREINA', 'Media kit — GENANDREINA'), desc: T('Presentación profesional del estudio.', 'Professional presentation of the studio.') },
  },
  og_image: '',
};
TITLES.seo = T('SEO de cada página', 'SEO per page');
const seoPage = (k, l) => ({ t: 'group', k, l, f: [i18n(F.text('title', 'Título SEO')), i18n(F.area('desc', 'Metadescripción'))] });
SCHEMAS.seo = [F.img('og_image', 'Imagen para compartir en redes (Open Graph, 1200×630)'), { t: 'group', k: 'pages', l: 'Páginas', f: Object.keys(DEFAULTS.seo.pages).map((k) => seoPage(k, k)) }];

// ---- Textos legales (borradores conformes a RGPD/LOPDGDD/LSSI-CE; REVISAR antes del lanzamiento comercial) ----
const LEGAL = {
  aviso: { slug: ['aviso-legal', 'legal-notice'], es: ['Aviso legal', `## 1. Datos identificativos
En cumplimiento del artículo 10 de la Ley 34/2002 de Servicios de la Sociedad de la Información y de Comercio Electrónico (LSSI-CE), se informa de que este sitio web es titularidad de:

- **Titular:** {{owner_name}}
- **NIF/NIE:** {{nif}}
- **Domicilio:** {{address}}
- **Correo electrónico:** {{email}}
- **Teléfono / WhatsApp:** {{phone}}
- **Datos registrales (si aplica):** {{registry}}
- **Sitio web:** {{site_url}}

## 2. Objeto
Este sitio presenta los servicios de creación de contenido, redes sociales y estrategia digital de GENANDREINA — Creative & Social Media Studio y permite solicitar información y reservar valoraciones.

## 3. Propiedad intelectual
Los textos, imágenes, vídeos, logotipos, diseños y demás contenidos del sitio pertenecen a su titular o se usan con autorización. Queda prohibida su reproducción, distribución o transformación sin permiso previo y por escrito. Los trabajos mostrados en el portafolio pertenecen a sus respectivos titulares y se muestran con fines de presentación profesional.

## 4. Responsabilidad
El titular procura que la información sea exacta y esté actualizada, pero no garantiza la ausencia de errores. Los contenidos de portafolio identificados como "trabajo conceptual o de muestra" no corresponden a encargos reales. El sitio puede contener enlaces a webs de terceros sobre cuyo contenido no se tiene control.

## 5. Legislación y jurisdicción
Este aviso se rige por la legislación española. Para cualquier controversia, las partes se someten a los juzgados y tribunales que correspondan conforme a la normativa aplicable, respetando los derechos de los consumidores y usuarios.`],
    en: ['Legal notice', `## 1. Identification
In accordance with Article 10 of Spanish Law 34/2002 on Information Society Services and Electronic Commerce (LSSI-CE), this website is owned by:

- **Owner:** {{owner_name}}
- **Tax ID:** {{nif}}
- **Address:** {{address}}
- **Email:** {{email}}
- **Phone / WhatsApp:** {{phone}}
- **Registration data (if applicable):** {{registry}}
- **Website:** {{site_url}}

## 2. Purpose
This website presents the content creation, social media and digital strategy services of GENANDREINA — Creative & Social Media Studio and allows visitors to request information and book assessments.

## 3. Intellectual property
Texts, images, videos, logos, designs and other content belong to the owner or are used with permission. Reproduction, distribution or transformation without prior written consent is prohibited. Works shown in the portfolio belong to their respective owners and are displayed for professional presentation.

## 4. Liability
The owner strives to keep information accurate and up to date but does not guarantee it is error-free. Portfolio items marked as "concept or sample work" do not correspond to real commissions. The site may link to third-party websites whose content is outside the owner's control.

## 5. Governing law
This notice is governed by Spanish law. Any dispute will be submitted to the courts that correspond under applicable rules, respecting consumers' rights.`] },
  privacidad: { slug: ['privacidad', 'privacy'], es: ['Política de privacidad', `## 1. Responsable del tratamiento
**{{owner_name}}** — NIF/NIE: {{nif}} — Domicilio: {{address}} — Correo: {{email}}.

## 2. Qué datos tratamos y para qué
- **Solicitud de valoración / reserva:** nombre, empresa, correo, teléfono, país, modalidad, fecha y hora, y la información del briefing que decidas aportar (redes, objetivos, necesidades, presupuesto orientativo…). **Finalidad:** gestionar tu solicitud, contactarte para concretar la reunión y preparar la valoración. **Base jurídica:** aplicación de medidas precontractuales a petición tuya (art. 6.1.b RGPD) y tu consentimiento al aceptar esta política.
- **Formulario de contacto:** nombre, correo, teléfono (opcional) y mensaje. **Finalidad:** responder a tu consulta. **Base jurídica:** consentimiento (art. 6.1.a RGPD).
- **Estadísticas de uso (solo si las aceptas):** páginas visitadas y un identificador pseudonimizado que no permite identificarte directamente. **Base jurídica:** consentimiento.
- **WhatsApp:** si pulsas "Enviar solicitud por WhatsApp", se abre tu aplicación con un mensaje preparado; el envío lo decides tú. Al hacerlo, WhatsApp (Meta) trata tus datos según su propia política.

## 3. Destinatarios
Los datos no se ceden a terceros salvo obligación legal. Pueden intervenir proveedores que prestan servicios al responsable (alojamiento, correo electrónico, y WhatsApp Business si se activa), con los que se formalizan los contratos de encargo del tratamiento que exige el RGPD. Si algún proveedor está fuera del Espacio Económico Europeo, se aplicarán las garantías adecuadas (por ejemplo, cláusulas contractuales tipo).

## 4. Conservación
Las solicitudes de reserva y mensajes se conservan mientras sean necesarios para atenderlos y, después, durante los plazos legales de prescripción de posibles responsabilidades. Puedes pedir su supresión en cualquier momento.

## 5. Tus derechos
Puedes ejercer los derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a {{email}}, acreditando tu identidad. Si consideras que no hemos atendido tus derechos, puedes reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).

## 6. Seguridad
Aplicamos medidas técnicas y organizativas razonables: conexión cifrada (HTTPS), acceso restringido a la administración con verificación en dos pasos y separación de los datos privados.

## 7. Menores
Los servicios están dirigidos a profesionales y empresas. No se recogen conscientemente datos de menores de 14 años.`],
    en: ['Privacy policy', `## 1. Data controller
**{{owner_name}}** — Tax ID: {{nif}} — Address: {{address}} — Email: {{email}}.

## 2. What data we process and why
- **Assessment request / booking:** name, company, email, phone, country, mode, date and time, and the briefing information you choose to provide. **Purpose:** manage your request, contact you to arrange the meeting and prepare the assessment. **Legal basis:** pre-contractual measures at your request (Art. 6.1.b GDPR) and your consent.
- **Contact form:** name, email, optional phone and message. **Purpose:** answer your enquiry. **Legal basis:** consent (Art. 6.1.a GDPR).
- **Usage statistics (only if you accept them):** pages visited and a pseudonymised identifier that does not directly identify you. **Legal basis:** consent.
- **WhatsApp:** if you press "Send request via WhatsApp", your app opens with a prepared message; sending it is your decision. WhatsApp (Meta) then processes your data under its own policy.

## 3. Recipients
Data is not disclosed to third parties except where legally required. Service providers (hosting, email and, if enabled, WhatsApp Business) may process data on our behalf under GDPR-compliant agreements. Where a provider is outside the EEA, appropriate safeguards (such as standard contractual clauses) apply.

## 4. Retention
Booking requests and messages are kept while needed to handle them and afterwards for the legal limitation periods. You may request deletion at any time.

## 5. Your rights
You may exercise your rights of access, rectification, erasure, objection, restriction and portability by writing to {{email}}, proving your identity. You may also complain to the Spanish Data Protection Agency (www.aepd.es).

## 6. Security
We apply reasonable technical and organisational measures: encrypted connection (HTTPS), restricted admin access with two-step verification, and separation of private data.

## 7. Minors
The services are aimed at professionals and companies. We do not knowingly collect data from children under 14.`] },
  cookies: { slug: ['cookies', 'cookies'], es: ['Política de cookies', `## ¿Qué son las cookies?
Son pequeños archivos que un sitio guarda en tu dispositivo. Este sitio usa el mínimo imprescindible.

## Cookies y almacenamiento que utilizamos
| Nombre | Tipo | Finalidad | Duración |
|---|---|---|---|
| \`ga_consent\` | Técnica (necesaria) | Recordar tu elección sobre cookies | 12 meses |
| \`ga_lang\` | Técnica (necesaria) | Recordar tu idioma | 12 meses |
| \`ga_admin\` | Técnica (necesaria) | Sesión de la propietaria (solo en el acceso privado) | Sesión |
| Almacenamiento de sesión del navegador | Técnica (necesaria) | Conservar los datos del formulario de reserva mientras lees los términos | Hasta cerrar la pestaña |
| Estadísticas propias | Analítica (opcional) | Contar visitas de forma agregada y pseudonimizada, **solo si las aceptas** | 12 meses |

No usamos cookies publicitarias ni de terceros. Las cookies técnicas no requieren consentimiento; las analíticas sí.

## Cómo gestionar tus preferencias
Puedes aceptar, rechazar o configurar las cookies no esenciales con el botón "Configurar cookies" del pie de página, y borrar las cookies desde tu navegador.`],
    en: ['Cookie policy', `## What are cookies?
Small files a site stores on your device. This site uses the bare minimum.

## Cookies and storage we use
| Name | Type | Purpose | Duration |
|---|---|---|---|
| \`ga_consent\` | Technical (necessary) | Remember your cookie choice | 12 months |
| \`ga_lang\` | Technical (necessary) | Remember your language | 12 months |
| \`ga_admin\` | Technical (necessary) | Owner session (private access only) | Session |
| Browser session storage | Technical (necessary) | Keep the booking form data while you read the terms | Until the tab is closed |
| First-party statistics | Analytics (optional) | Count visits in aggregate, pseudonymised form, **only if you accept** | 12 months |

We do not use advertising or third-party cookies. Technical cookies do not require consent; analytics do.

## Managing your preferences
You can accept, reject or configure non-essential cookies with the "Cookie settings" button in the footer, and delete cookies in your browser.`] },
  terminos: { slug: ['terminos', 'terms'], es: ['Términos y condiciones', `## 1. Aceptación
El uso de este sitio implica la aceptación de estos términos. Si no estás de acuerdo, te pedimos que no lo utilices.

## 2. Uso del sitio
Te comprometes a usar el sitio de forma lícita, a no enviar información falsa y a no intentar acceder a áreas privadas ni alterar su funcionamiento.

## 3. Información y servicios
La información del sitio tiene carácter informativo. Los servicios, alcance, plazos y precios definitivos se recogen en la propuesta o contrato de cada proyecto. Los planes mostrados son orientativos y pueden modificarse.

## 4. Solicitudes y valoraciones
Solicitar una valoración no garantiza la cita: la propietaria la confirmará personalmente. Consulta también las Condiciones de reserva.

## 5. Propiedad intelectual
Todo el contenido del sitio está protegido. Los derechos de uso de los trabajos que se realicen para clientes se acuerdan por escrito.

## 6. Modificaciones
Podemos actualizar estos términos; la versión vigente es la publicada en esta página.

## 7. Ley aplicable
Legislación española. Los consumidores conservan los derechos que les reconoce la normativa aplicable.`],
    en: ['Terms and conditions', `## 1. Acceptance
Using this site implies acceptance of these terms. If you disagree, please do not use it.

## 2. Use of the site
You agree to use the site lawfully, not to submit false information and not to attempt to access private areas or alter its operation.

## 3. Information and services
Site information is for guidance. Final services, scope, timeframes and prices are set out in each project’s proposal or contract. Plans shown are indicative and may change.

## 4. Requests and assessments
Requesting an assessment does not guarantee the appointment: the owner will confirm it personally. See also the Booking conditions.

## 5. Intellectual property
All site content is protected. Usage rights over work produced for clients are agreed in writing.

## 6. Changes
We may update these terms; the current version is the one published on this page.

## 7. Governing law
Spanish law. Consumers keep the rights granted by applicable rules.`] },
  contratacion: { slug: ['condiciones-contratacion', 'hiring-conditions'], es: ['Condiciones de contratación', `## 1. Proceso
Tras la valoración inicial se envía una propuesta con alcance, entregables, plazos, precio y forma de pago. La contratación se formaliza cuando ambas partes aceptan la propuesta o firman el contrato.

## 2. Planes mensuales
Los planes son mensuales. Las cantidades (publicaciones, reels, historias, jornadas y reuniones) son las indicadas en la propuesta aceptada. Lo no consumido en un mes no se acumula salvo pacto expreso.

## 3. Elementos que se acuerdan por separado
La inversión publicitaria, los derechos de uso del contenido y los desplazamientos adicionales no están incluidos y se acuerdan por separado.

## 4. Colaboración del cliente
El cliente facilita materiales, accesos, ubicaciones y aprobaciones en plazo. Los retrasos pueden afectar a las fechas de entrega.

## 5. Revisiones y aprobación
El número de rondas de revisión se indica en la propuesta. La publicación se realiza tras la aprobación del cliente.

## 6. Pago
Las formas y plazos de pago figuran en la propuesta o contrato. {{pending_payment_terms}}

## 7. Consumidores
Si el cliente actúa como consumidor, mantiene los derechos que le reconoce la normativa aplicable, incluidos los de desistimiento cuando proceda.`],
    en: ['Hiring conditions', `## 1. Process
After the initial assessment a proposal is sent with scope, deliverables, timeframes, price and payment method. Hiring is formalised when both parties accept the proposal or sign the contract.

## 2. Monthly plans
Plans are monthly. Quantities (posts, reels, stories, sessions and meetings) are those in the accepted proposal. Unused items do not roll over unless expressly agreed.

## 3. Items agreed separately
Ad spend, content usage rights and additional travel are not included and are agreed separately.

## 4. Client cooperation
The client provides materials, access, locations and approvals on time. Delays may affect delivery dates.

## 5. Revisions and approval
The number of revision rounds is stated in the proposal. Publishing takes place after client approval.

## 6. Payment
Payment methods and terms are stated in the proposal or contract. {{pending_payment_terms}}

## 7. Consumers
Where the client acts as a consumer, they keep the rights granted by applicable rules, including withdrawal rights where applicable.`] },
  cancelacion: { slug: ['politica-cancelacion', 'cancellation-policy'], es: ['Política de cancelación', `## Valoraciones gratuitas
Si no puedes asistir, avísame cuanto antes por WhatsApp o correo indicando tu referencia, para poder liberar el hueco y reprogramar. Si no avisas y no te presentas, podré no aceptar nuevas valoraciones gratuitas.

## Reuniones presenciales
Como me desplazo en transporte público, te agradezco avisar con la mayor antelación posible si necesitas cancelar o cambiar una reunión presencial.

## Reuniones de pago y planes contratados
Las condiciones de cancelación de consultas de pago y de planes mensuales se indican en la propuesta o contrato correspondiente.

## Cambios por mi parte
Si necesito reprogramar una cita, te propondré una nueva fecha. Ninguna cita se considera confirmada hasta que te lo comunique personalmente.

*Esta política puede ajustarse; la versión vigente es la publicada aquí.*`],
    en: ['Cancellation policy', `## Free assessments
If you cannot attend, please let me know as soon as possible by WhatsApp or email quoting your reference so I can release the slot and reschedule. If you do not show up and do not warn me, I may decline further free assessments.

## In-person meetings
As I travel by public transport, please give as much notice as possible if you need to cancel or change an in-person meeting.

## Paid meetings and contracted plans
Cancellation terms for paid consultations and monthly plans are stated in the relevant proposal or contract.

## Changes on my side
If I need to reschedule, I will propose a new date. No appointment is considered confirmed until I tell you personally.

*This policy may be adjusted; the current version is the one published here.*`] },
  reservas: { slug: ['condiciones-reserva', 'booking-conditions'], es: ['Condiciones de reserva', `## Cómo funciona
1. Eliges modalidad (videollamada o presencial), fecha y hora entre los huecos disponibles.
2. Rellenas tus datos y el briefing y aceptas estas condiciones y la política de privacidad.
3. Tu solicitud queda registrada con un número de referencia. **Es una solicitud, no una confirmación.**
4. Génesis te contacta por WhatsApp o correo para concretar los detalles y confirmar, rechazar o reprogramar.

## Valoración gratuita
La primera valoración es gratuita y dura 30 minutos. Las siguientes consultas pueden ser gratuitas o de pago según el caso.

## Antelación y horarios
Se requieren tres días hábiles de antelación. Videollamadas: lunes a viernes, 10:00–16:00. Presenciales: lunes a viernes, 14:00–16:00, en Los Cristianos, La Camella o Valle San Lorenzo (horario de Canarias). Se dejan márgenes entre reuniones para desplazamientos.

## Lugar de las reuniones presenciales
Eliges la zona; el establecimiento lo elige Génesis y te lo comunicará al confirmar. Para videollamadas, recibirás el enlace al confirmar.

## Solicitudes repetidas
La primera valoración gratuita es única por persona o empresa; para otra reunión, contacta directamente.

## Cancelaciones
Consulta la Política de cancelación.`],
    en: ['Booking conditions', `## How it works
1. You choose a mode (video call or in person), date and time among the available slots.
2. You fill in your details and the briefing and accept these conditions and the privacy policy.
3. Your request is recorded with a reference number. **It is a request, not a confirmation.**
4. Génesis contacts you by WhatsApp or email to arrange details and confirm, decline or reschedule.

## Free assessment
The first assessment is free and lasts 30 minutes. Later consultations may be free or paid depending on the case.

## Notice and hours
Three business days’ notice are required. Video calls: Monday to Friday, 10:00–16:00. In person: Monday to Friday, 14:00–16:00, in Los Cristianos, La Camella or Valle San Lorenzo (Canary Islands time). Margins are left between meetings for travel.

## In-person venue
You choose the area; the venue is chosen by Génesis and communicated on confirmation. For video calls you will receive the link on confirmation.

## Repeat requests
The free first assessment is one per person or company; for another meeting, please contact directly.

## Cancellations
See the Cancellation policy.`] },
  datos: { slug: ['tratamiento-datos', 'data-processing'], es: ['Tratamiento de datos personales', `## Resumen
Esta página resume cómo se tratan los datos que facilitas. El detalle completo está en la Política de privacidad.

| Tratamiento | Datos | Finalidad | Base jurídica | Conservación |
|---|---|---|---|---|
| Solicitudes de valoración | Identificación, contacto, briefing | Gestionar la cita y preparar la reunión | Medidas precontractuales y consentimiento | Mientras sea necesario y plazos legales |
| Mensajes de contacto | Nombre, correo, teléfono, mensaje | Responder consultas | Consentimiento | Mientras sea necesario |
| Estadísticas | Páginas vistas, identificador pseudonimizado | Mejorar el sitio | Consentimiento | 12 meses |

## Encargados del tratamiento
Alojamiento del sitio y base de datos: {{pending_hosting}}. Correo electrónico: {{pending_email_provider}}. WhatsApp Business (si se activa): Meta Platforms Ireland Ltd.

## Ejercicio de derechos
Escribe a {{email}}. Responderemos en el plazo legal (un mes, prorrogable).

## Brechas de seguridad
En caso de brecha que afecte a tus derechos, se notificará a la AEPD y, cuando proceda, a las personas afectadas.`],
    en: ['Personal data processing', `## Summary
This page summarises how the data you provide is processed. Full details are in the Privacy policy.

| Processing | Data | Purpose | Legal basis | Retention |
|---|---|---|---|---|
| Assessment requests | Identification, contact, briefing | Manage the appointment and prepare the meeting | Pre-contractual measures and consent | As needed and legal periods |
| Contact messages | Name, email, phone, message | Answer enquiries | Consent | As needed |
| Statistics | Page views, pseudonymised identifier | Improve the site | Consent | 12 months |

## Processors
Site hosting and database: {{pending_hosting}}. Email: {{pending_email_provider}}. WhatsApp Business (if enabled): Meta Platforms Ireland Ltd.

## Exercising rights
Write to {{email}}. We will reply within the legal period (one month, extendable).

## Data breaches
In case of a breach affecting your rights, the AEPD and, where applicable, affected individuals will be notified.`] },
};
const LEGAL_KEYS = Object.keys(LEGAL);
for (const k of LEGAL_KEYS) {
  const key = 'legal_' + k;
  DEFAULTS[key] = { title: T(LEGAL[k].es[0], LEGAL[k].en[0]), body: T(LEGAL[k].es[1], LEGAL[k].en[1]), reviewed: false };
  TITLES[key] = T('Legal: ' + LEGAL[k].es[0], 'Legal: ' + LEGAL[k].en[0]);
  SCHEMAS[key] = [i18n(F.text('title', 'Título')), i18n(F.md('body', 'Texto (usa ## para títulos; {{nif}}, {{address}}… se rellenan con tus datos legales)', { rows: 22 })), F.bool('reviewed', 'He revisado este texto con un profesional (oculta el aviso interno)')];
}

const KEYS = Object.keys(DEFAULTS);

// ------------------------------------------------------------------ almacén
function merge(def, val) { // completa lo que falte con valores por defecto (sin pisar lo editado)
  if (Array.isArray(def)) return Array.isArray(val) ? val : def;
  if (def && typeof def === 'object') {
    if (val == null || typeof val !== 'object' || Array.isArray(val)) return def;
    const out = { ...val };
    for (const k of Object.keys(def)) out[k] = k in val ? merge(def[k], val[k]) : def[k];
    return out;
  }
  return val === undefined ? def : val;
}
function get(key, { draft = false } = {}) {
  if (!DEFAULTS[key]) return null;
  const r = db.prepare('SELECT draft,published FROM content WHERE key=?').get(key);
  const raw = r ? (draft && r.draft ? r.draft : r.published) : null;
  return merge(DEFAULTS[key], P(raw, null));
}
function info(key) {
  const r = db.prepare('SELECT draft,published,updated_at,published_at FROM content WHERE key=?').get(key);
  return { key, hasDraft: !!(r && r.draft && r.draft !== r.published), published: !!(r && r.published), updated_at: r?.updated_at, published_at: r?.published_at };
}
function saveDraft(key, data) {
  db.prepare("INSERT INTO content(key,draft,updated_at) VALUES(?,?,datetime('now')) ON CONFLICT(key) DO UPDATE SET draft=excluded.draft, updated_at=datetime('now')").run(key, J(data));
}
function publish(key, label = '') {
  const r = db.prepare('SELECT draft,published FROM content WHERE key=?').get(key);
  const data = r?.draft || r?.published || J(DEFAULTS[key]);
  db.prepare("INSERT INTO content(key,draft,published,updated_at,published_at) VALUES(?,?,?,datetime('now'),datetime('now')) ON CONFLICT(key) DO UPDATE SET published=excluded.published, draft=excluded.draft, published_at=datetime('now'), updated_at=datetime('now')").run(key, data, data);
  db.prepare('INSERT INTO content_versions(key,data,label) VALUES(?,?,?)').run(key, data, label || 'Publicación');
  db.prepare('DELETE FROM content_versions WHERE key=? AND id NOT IN (SELECT id FROM content_versions WHERE key=? ORDER BY id DESC LIMIT 50)').run(key, key);
}
function discard(key) { db.prepare('UPDATE content SET draft=published WHERE key=?').run(key); }
function versions(key) { return db.prepare('SELECT id,label,created_at FROM content_versions WHERE key=? ORDER BY id DESC LIMIT 50').all(key); }
function restore(key, vid) {
  const v = db.prepare('SELECT data FROM content_versions WHERE key=? AND id=?').get(key, vid);
  if (!v) return false; saveDraft(key, P(v.data)); return true;
}
function all(opts) { return Object.fromEntries(KEYS.map((k) => [k, get(k, opts)])); }

module.exports = { DEFAULTS, SCHEMAS, TITLES, KEYS, LEGAL_KEYS, LEGAL, get, info, saveDraft, publish, discard, versions, restore, all, merge };
