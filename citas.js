const MODO_DEMO_PUBLICA = typeof DEMO_PUBLICA !== "undefined" && DEMO_PUBLICA === true;
const SUPABASE_CONFIGURADO = MODO_DEMO_PUBLICA || !SUPABASE_URL.includes("TU-PROYECTO");

function obtenerDisponibilidadDemo(diasHaciaAdelante) {
  const dias = [];
  const partesFecha = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Santo_Domingo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const parte = (tipo) => Number(partesFecha.find((item) => item.type === tipo).value);
  const cursor = new Date(Date.UTC(parte("year"), parte("month") - 1, parte("day") + 1));

  while (dias.length < Math.min(diasHaciaAdelante, 7)) {
    const diaSemana = cursor.getUTCDay();
    if (diaSemana !== 0 && diaSemana !== 6) {
      dias.push({
        fecha: formatearFechaISO(cursor),
        horas: ["09:00", "10:00", "14:00", "15:00"],
      });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return { total_consultores: 2, dias };
}

async function llamarRPC(nombreFuncion, parametros) {
  const respuesta = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${nombreFuncion}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(parametros),
  });
  const datos = await respuesta.json();
  if (!respuesta.ok) {
    throw new Error(datos?.message || "Error de conexión");
  }
  return datos;
}

function formatearFechaISO(fecha) {
  return fecha.toISOString().slice(0, 10);
}

// El día de hoy en hora de Santo Domingo. Con toISOString() se usaría la
// fecha UTC, que después de las 8 de la noche local ya es mañana — y toda la
// lógica de fechas del proyecto (incluida la de Postgres) va en hora local.
function hoyEnSantoDomingo() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santo_Domingo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
  return partes; // en-CA entrega directamente AAAA-MM-DD
}

async function obtenerDisponibilidad(diasHaciaAdelante = 14) {
  if (MODO_DEMO_PUBLICA) return obtenerDisponibilidadDemo(diasHaciaAdelante);
  const hoy = new Date();
  const limite = new Date();
  limite.setDate(hoy.getDate() + diasHaciaAdelante);
  return llamarRPC("visas_get_disponibilidad", {
    p_desde: formatearFechaISO(hoy),
    p_hasta: formatearFechaISO(limite),
  });
}

// Cuánto dura la consulta de un trámite. Es la misma regla del panel y del
// servidor (que es el que manda): 1 hora para Iniciar Proceso, perdón
// migratorio, residencia y ciudadanía; 30 minutos para lo demás.
function duracionDelTramite(servicioId, ...textos) {
  if (servicioId === "proceso") return 60;
  return /perd[oó]n|residencia|ciudadan[ií]a|petici[oó]n|te pidi[oó]/i.test(textos.filter(Boolean).join(" ")) ? 60 : 30;
}

// El horario general del equipo: solo días y horas, sin nombres.
async function obtenerHorariosWeb(duracion) {
  return llamarRPC("visas_web_horarios", { p_duracion: duracion });
}

// Qué trámites tienen precio de proceso completo. Los demás solo ofrecen
// consulta. El servidor devuelve identificadores, nunca montos.
async function obtenerServiciosWeb() {
  return llamarRPC("visas_web_servicios", {});
}

// Pide un horario. No queda agendado hasta que el equipo verifica el pago.
async function solicitarCitaWeb(datos) {
  return llamarRPC("visas_web_solicitar", {
    p_nombre: datos.nombre,
    p_telefono: datos.telefono,
    p_pais_id: datos.paisId,
    p_pais_nombre: datos.paisNombre,
    p_categoria_id: datos.categoriaId,
    p_categoria_nombre: datos.categoriaNombre,
    p_caso_id: datos.casoId,
    p_caso_nombre: datos.casoNombre,
    p_fecha: datos.fecha,
    p_hora: datos.hora,
    p_tipo_servicio: datos.tipoServicio,
    p_etapa: datos.etapa ?? null,
    p_datos_caso: datos.datosCaso ?? null,
    p_email: datos.email ?? null,
    p_perfil: datos.perfil ?? null,
  });
}

// Le avisa por correo al equipo que entró una solicitud. Es un extra: si
// falla o tarda, el cliente sigue igual a su página de pago (keepalive deja
// que el aviso termine aunque la página ya haya cambiado).
async function avisarSolicitudAlEquipo(token) {
  const aviso = fetch(`${SUPABASE_FUNCTIONS_URL}/visas-notificar-solicitud`, {
    method: "POST",
    keepalive: true,
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  }).catch((e) => console.warn("No se pudo avisar al equipo por correo:", e));
  // Se espera un momento, no más: el cliente no tiene por qué quedarse mirando.
  await Promise.race([aviso, new Promise((listo) => setTimeout(listo, 3500))]);
}

async function crearCita(datos) {
  if (MODO_DEMO_PUBLICA) {
    return { ok: true, token: "demo-publica", id: "demo-publica" };
  }
  return llamarRPC("visas_crear_cita", {
    p_nombre: datos.nombre,
    p_email: datos.email,
    p_pais_id: datos.paisId,
    p_pais_nombre: datos.paisNombre,
    p_categoria_id: datos.categoriaId,
    p_categoria_nombre: datos.categoriaNombre,
    p_caso_id: datos.casoId,
    p_caso_nombre: datos.casoNombre,
    p_precio: datos.precio,
    p_fecha: datos.fecha,
    p_hora: datos.hora,
    p_perfil: datos.perfil ?? null,
    p_tipo_servicio: datos.tipoServicio ?? SERVICIO_POR_DEFECTO,
    p_etapa: datos.etapa ?? null,
    p_datos_caso: datos.datosCaso ?? null,
  });
}

async function obtenerFormulario(token) {
  return llamarRPC("visas_get_formulario_por_token", { p_token: token });
}

async function guardarFormulario(token, formulario) {
  return llamarRPC("visas_guardar_formulario", {
    p_token: token,
    p_formulario: formulario,
  });
}

async function notificarFormularioListo(token) {
  try {
    const respuesta = await fetch(`${SUPABASE_FUNCTIONS_URL}/visas-notificar-formulario-listo`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ token }),
    });
    return respuesta.ok;
  } catch (e) {
    console.warn("No se pudo avisar que el formulario quedó listo:", e);
    return false;
  }
}

async function avisarFormularioListo(token) {
  let enviado = await notificarFormularioListo(token);
  if (!enviado) enviado = await notificarFormularioListo(token);
  return enviado;
}

// El error trae, si la sala aún no abre, la hora en que abre.
function errorDeReunion(datos) {
  const error = new Error(datos?.error || "reunion_no_disponible");
  error.abreEn = datos?.abre_en || null;
  return error;
}

// "lunes 7 de diciembre a las 4:30 PM", siempre en hora de RD.
function cuandoAbreLaSala(segundos) {
  const fecha = new Date(segundos * 1000);
  const dia = new Intl.DateTimeFormat("es-DO", { timeZone: "America/Santo_Domingo", weekday: "long", day: "numeric", month: "long" }).format(fecha).replace(",", "");
  const hora = new Intl.DateTimeFormat("en-US", { timeZone: "America/Santo_Domingo", hour: "numeric", minute: "2-digit" }).format(fecha);
  return `${dia} a las ${hora}`;
}

async function entrarReunionCliente(token) {
  const respuesta = await fetch(`${SUPABASE_FUNCTIONS_URL}/visas-reunion-daily`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ accion: "cliente", token }),
  });
  const datos = await respuesta.json();
  if (!respuesta.ok) throw errorDeReunion(datos);
  return datos;
}

async function entrarReunionInvitado(token) {
  const respuesta = await fetch(`${SUPABASE_FUNCTIONS_URL}/visas-reunion-daily`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ accion: "invitado", token }),
  });
  const datos = await respuesta.json();
  if (!respuesta.ok) throw errorDeReunion(datos);
  return datos;
}

// El enlace que el cliente le pasa a la otra persona. Se arma con la URL de
// la página actual para que funcione igual en local que en el dominio final.
function enlaceDeInvitado(invitadoToken) {
  return new URL(`invitado.html?invitado=${invitadoToken}`, window.location.href).href;
}

async function notificarCita(token) {
  if (MODO_DEMO_PUBLICA) return true;
  try {
    const respuesta = await fetch(`${SUPABASE_FUNCTIONS_URL}/visas-notificar-cita`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ token }),
    });
    return respuesta.ok;
  } catch (e) {
    console.warn("No se pudo notificar por correo (la cita sí quedó guardada):", e);
    return false;
  }
}

function nombreDelDia(fechaISO) {
  const dias = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  const fecha = new Date(anio, mes - 1, dia);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const manana = new Date(hoy);
  manana.setDate(hoy.getDate() + 1);
  // Siempre con la fecha completa: "Mañana" a secas confunde a quien abre la
  // página de noche o la deja abierta de un día para otro.
  const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const completa = `${dias[fecha.getDay()]} ${dia} de ${meses[mes - 1]}`;
  if (fecha.getTime() === hoy.getTime()) return `Hoy, ${completa}`;
  if (fecha.getTime() === manana.getTime()) return `Mañana, ${completa}`;
  return completa.charAt(0).toUpperCase() + completa.slice(1);
}

function formatearHora12(hora) {
  const horaOriginal = String(hora || "");
  const coincidencia = /^(\d{1,2}):(\d{2})/.exec(horaOriginal);
  if (!coincidencia) return horaOriginal;

  const horaNumerica = Number(coincidencia[1]);
  const minutos = coincidencia[2];
  if (horaNumerica > 23 || Number(minutos) > 59) return horaOriginal;
  const periodo = horaNumerica >= 12 ? "PM" : "AM";
  const horaVisible = horaNumerica % 12 || 12;
  return minutos === "00"
    ? `${horaVisible} ${periodo}`
    : `${horaVisible}:${minutos} ${periodo}`;
}
