// Configuración exclusiva del sitio público. No conecta con Supabase ni
// permite crear citas o enviar correos reales.
const DEMO_PUBLICA = true;
const SUPABASE_URL = "https://demo.invalid";
const SUPABASE_ANON_KEY = "demo";
const SUPABASE_FUNCTIONS_URL = "https://demo.invalid/functions/v1";

// Lanzamiento "a la antigua": mientras no haya pago con tarjeta, agendar y
// pagar se coordina por WhatsApp. Con esto encendido, los botones de los
// servicios y el resultado del test abren WhatsApp, y agendar.html no se usa.
const AGENDA_POR_WHATSAPP = true;
// WhatsApp oficial del negocio. Formato: código de país + número, sin "+" ni
// espacios.
const WHATSAPP_NEGOCIO = "18098620377";

// Cloudflare Web Analytics del sitio público (token público por diseño: va en
// la página). Ver métricas en el panel de Cloudflare → Web Analytics.
const CLOUDFLARE_ANALYTICS_TOKEN = "1269a4b26efa482cb55d55d9a6909a4c";
const REGISTRO_TEST_URL = "https://ldkkpbnehxkurccivzps.supabase.co";
const REGISTRO_TEST_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxka2twYm5laHhrdXJjY2l2enBzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI4NzgzNTEsImV4cCI6MjA5ODQ1NDM1MX0.VRHJ5zPhJvbhBNyJo1fq2WV1_JN-_KBlaDWkEFTSMvg";
