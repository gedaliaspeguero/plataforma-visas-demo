// ds160.js — el cliente llena su DS-160 desde Mi expediente.
//
// Entra con la sesión de su expediente: el correo "Tu formulario DS-160"
// trae un enlace de un solo uso que abre la sesión y lo trae aquí. Sin sesión,
// lo manda a expediente.html para que pida su enlace con su correo.
//
// Una pregunta por pantalla, con el mismo flujo del test pero formal. Se
// guarda solo después de cada respuesta: puede dejarlo y seguir otro día con
// el mismo enlace. Al final lo envía a su asesora. El proceso empieza cuando
// se confirma el pago de los honorarios (decisión 7 dic 2026).
//
// Formato de cada respuesta (por id de pregunta):
//   texto: "…" · sí/no y opciones: { v: "si" | "no" | opción, det: "…" } · { na: true } = no aplica

const contenido = document.getElementById("ds-contenido");
const indicador = document.getElementById("ds-guardado");
const CLAVE_SESION = "tvl-expediente-sesion";
// Descartar respaldos antiguos sin identidad; el borrador solo vive en memoria.
for (const tipo of ["ds160", "ds260", "i130"]) {
  try { localStorage.removeItem(`tvl-${tipo}-respaldo`); } catch (e) { /* almacenamiento bloqueado */ }
}
const FUNCION = `${SUPABASE_FUNCTIONS_URL}/visas-expediente`;

function leerSesion() {
  try { return localStorage.getItem(CLAVE_SESION); } catch (e) { return null; }
}
const SESION = leerSesion();
const AVISO_PAGO = "Puedes ir llenando todo con calma. Tu proceso empieza cuando se confirme el pago de los honorarios: nada se envía a la embajada sin tu pago.";

const estado = { respuestas: {}, indice: 0, nombre: "", enviado: false, guardando: null, pendiente: false };

function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function llamar(accion, extra = {}) {
  if (!sesionActiva()) throw new Error("sesion_cambiada");
  const r = await fetch(FUNCION, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ accion, sesion: SESION, ...extra }),
  });
  const datos = await r.json().catch(() => ({ error: "error_interno" }));
  if (!sesionActiva()) throw new Error("sesion_cambiada");
  if (r.status === 401 || datos?.error === "sesion_vencida") {
    try { localStorage.removeItem(CLAVE_SESION); } catch (e) { /* almacenamiento bloqueado */ }
    invalidar();
    throw new Error("sesion_vencida");
  }
  if (!r.ok && datos?.error !== "ya_enviado") throw new Error("error_guardado");
  return datos;
}

// ---------- guardar ----------

const respondida = (id) => estado.respuestas[id] !== undefined;
const cuantasRespondidas = () => DS160_PREGUNTAS.filter((p) => respondida(p.id)).length;

let invalidada = false;
let enviando = false;
let reintento;

function invalidar() {
  if (invalidada) return;
  invalidada = true;
  clearTimeout(reintento);
  estado.pendiente = false;
  estado.respuestas = {};
  estado.nombre = "";
  contenido.replaceChildren();
  indicador.textContent = "";
  location.replace("expediente.html");
}

function sesionActiva() {
  if (!SESION || leerSesion() !== SESION) invalidar();
  return !invalidada;
}

window.addEventListener("storage", (e) => {
  if (e.key === null || (e.key === CLAVE_SESION && e.newValue !== SESION)) invalidar();
});
window.addEventListener("pageshow", sesionActiva);
window.addEventListener("beforeunload", (e) => {
  if (!invalidada && (estado.pendiente || estado.guardando || enviando)) {
    e.preventDefault();
    e.returnValue = true;
  }
});

// Todos los consumidores esperan la cola completa, incluida la última edición.
function guardar() {
  if (estado.enviado || !sesionActiva()) return false;
  clearTimeout(reintento);
  if (!estado.guardando) estado.guardando = vaciarCola();
  return estado.guardando;
}

async function vaciarCola() {
  indicador.textContent = "Guardando…";
  try {
    while (estado.pendiente && sesionActiva()) {
      estado.pendiente = false;
      let r;
      try {
        r = await llamar("ds160_guardar", { respuestas: estado.respuestas, respondidas: cuantasRespondidas(), total: DS160_PREGUNTAS.length });
      } catch (e) {
        if (invalidada) return false;
      }
      if (r?.error === "ya_enviado") {
        estado.enviado = true;
        estado.pendiente = false;
        pantallaEnviado();
        return false;
      }
      if (estado.pendiente) continue;
      if (!r?.ok) {
        estado.pendiente = true;
        indicador.textContent = "Sin guardar. Mantén esta página abierta.";
        if (!r || r.error === "error_interno") reintento = setTimeout(guardar, 10000);
        return false;
      }
    }
    if (invalidada) return false;
    indicador.textContent = "Guardado";
    return true;
  } finally {
    estado.guardando = null;
  }
}
window.addEventListener("online", () => {
  if (estado.pendiente && !enviando) guardar();
});

function responder(id, valor) {
  if (enviando || estado.enviado || !sesionActiva()) return;
  estado.pendiente = true;
  estado.respuestas[id] = valor;
  guardar();
}

// ---------- pantallas ----------

function cabecera(i) {
  const p = DS160_PREGUNTAS[i];
  const enSeccion = DS160_PREGUNTAS.filter((x) => x.seccion === p.seccion);
  const posicion = enSeccion.indexOf(p) + 1;
  const nombreSeccion = DS160_SECCIONES.find(([k]) => k === p.seccion)?.[1] ?? "";
  const avance = Math.round((cuantasRespondidas() / DS160_PREGUNTAS.length) * 100);
  return `
    <div class="ds-cabeza">
      <div class="ds-seccion"><span>${escapar(nombreSeccion)} · ${posicion} de ${enSeccion.length}</span><span>${avance}%</span></div>
      <div class="ds-avance" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${avance}"><div style="width:${avance}%"></div></div>
    </div>`;
}

function pantallaInicio() {
  const hechas = cuantasRespondidas();
  const total = DS160_PREGUNTAS.length;
  contenido.innerHTML = `
    <h1>${estado.nombre ? `Hola, ${escapar(estado.nombre)}` : "Tu formulario DS-160"}</h1>
    <p class="ds-ayuda">Este es el formulario para tu solicitud de visa americana. Son ${total} preguntas en ${DS160_SECCIONES.length} partes. Se guarda solo: si te falta algún dato, puedes dejarlo y seguir otro día con este mismo enlace.</p>
    <p class="ds-aviso">${AVISO_PAGO}</p>
    <div class="ds-tarjeta">
      <p style="margin:0 0 14px;">${hechas ? `Llevas <b>${hechas} de ${total}</b> respuestas.` : "Ten a mano tu pasaporte y tu cédula."}</p>
      <button class="ds-boton ancho" id="ds-empezar">${hechas ? "Seguir donde lo dejé" : "Empezar"}</button>
      ${hechas ? `<button class="ds-texto subrayado" id="ds-revisar" style="margin-top:12px;">Ver mis respuestas por partes</button>` : ""}
    </div>`;
  document.getElementById("ds-empezar").onclick = () => {
    const siguiente = DS160_PREGUNTAS.findIndex((p) => !respondida(p.id));
    siguiente === -1 ? pantallaRevision() : pantallaPregunta(siguiente);
  };
  document.getElementById("ds-revisar")?.addEventListener("click", pantallaRevision);
}

function avanzar(i) {
  if (i + 1 >= DS160_PREGUNTAS.length) return pantallaRevision();
  pantallaPregunta(i + 1);
}

// Las preguntas de opciones con ayuda ("Si es otra, especifique") piden un
// detalle cuando la opción elegida no es la primera.
const pideDetalle = (p, valor) => p.tipo === "opciones" && p.ayuda && p.opciones.indexOf(valor) > 0;

function pantallaPregunta(i) {
  estado.indice = i;
  const p = DS160_PREGUNTAS[i];
  const previa = estado.respuestas[p.id];
  const valorPrevio = previa && typeof previa === "object" ? previa.v : undefined;
  const detallePrevio = previa && typeof previa === "object" ? previa.det || "" : "";
  const textoPrevio = typeof previa === "string" ? previa : "";

  let control = "";
  if (p.tipo === "si_no") {
    control = `<div class="ds-opciones ds-sino">
      <button class="ds-opcion${valorPrevio === "si" ? " elegida" : ""}" data-valor="si">Sí</button>
      <button class="ds-opcion${valorPrevio === "no" ? " elegida" : ""}" data-valor="no">No</button></div>`;
  } else if (p.tipo === "opciones") {
    control = `<div class="ds-opciones">${p.opciones.map((o) => `<button class="ds-opcion${valorPrevio === o ? " elegida" : ""}" data-valor="${escapar(o)}">${escapar(o)}</button>`).join("")}</div>`;
  } else {
    const largo = ["texto_largo", "direccion", "lista"].includes(p.tipo);
    const tipoInput = { fecha: "date", telefono: "tel", correo: "email", numero: "text" }[p.tipo] || "text";
    const modo = { telefono: "tel", correo: "email", numero: "decimal" }[p.tipo] || "text";
    control = largo
      ? `<textarea class="ds-campo" id="ds-valor" rows="4">${escapar(textoPrevio)}</textarea>`
      : `<input class="ds-campo" id="ds-valor" type="${tipoInput}" inputmode="${modo}" autocomplete="off" value="${escapar(textoPrevio)}" />`;
  }

  contenido.innerHTML = `
    ${cabecera(i)}
    <h1>${escapar(p.texto)}</h1>
    ${p.ayuda ? `<p class="ds-ayuda">${escapar(p.ayuda)}</p>` : ""}
    ${control}
    <div id="ds-detalle" hidden>
      <label class="ds-detalle-etiqueta" for="ds-det">${escapar(p.si_si || "Especifica")}</label>
      <textarea class="ds-campo" id="ds-det" rows="3">${escapar(detallePrevio)}</textarea>
    </div>
    <p class="ds-error" id="ds-error" role="alert" hidden></p>
    <div class="ds-acciones">
      <button class="ds-texto" id="ds-atras">${i === 0 ? "Inicio" : "← Atrás"}</button>
      <span>
        ${["si_no", "opciones"].includes(p.tipo) ? "" : `<button class="ds-texto subrayado" id="ds-na" style="margin-right:14px;">No aplica</button>`}
        <button class="ds-boton" id="ds-siguiente" hidden>Siguiente</button>
      </span>
    </div>`;

  const error = document.getElementById("ds-error");
  const avisar = (t) => { error.textContent = t; error.hidden = false; };
  const caja = document.getElementById("ds-detalle");
  const siguiente = document.getElementById("ds-siguiente");
  let elegido = valorPrevio;

  document.getElementById("ds-atras").onclick = () => (i === 0 ? pantallaInicio() : pantallaPregunta(i - 1));
  document.getElementById("ds-na")?.addEventListener("click", () => { responder(p.id, { na: true }); avanzar(i); });

  const mostrarDetalle = () => {
    caja.hidden = false;
    siguiente.hidden = false;
    document.getElementById("ds-det").focus();
  };

  if (p.tipo === "si_no" || p.tipo === "opciones") {
    contenido.querySelectorAll(".ds-opcion").forEach((b) => {
      b.onclick = () => {
        elegido = b.dataset.valor;
        contenido.querySelectorAll(".ds-opcion").forEach((x) => x.classList.toggle("elegida", x === b));
        error.hidden = true;
        const conDetalle = (p.tipo === "si_no" && elegido === "si" && p.si_si) || pideDetalle(p, elegido);
        if (conDetalle) return mostrarDetalle();
        responder(p.id, { v: elegido });
        avanzar(i);
      };
    });
    // Al volver a una respuesta con detalle, la caja se ve de una vez.
    if ((p.tipo === "si_no" && valorPrevio === "si" && p.si_si) || pideDetalle(p, valorPrevio)) mostrarDetalle();
    siguiente.onclick = () => {
      const det = document.getElementById("ds-det").value.trim();
      if (!det) return avisar("Escribe los detalles para que tu asesora los tenga.");
      responder(p.id, { v: elegido, det });
      avanzar(i);
    };
  } else {
    const campo = document.getElementById("ds-valor");
    siguiente.hidden = false;
    campo.focus();
    if (campo.tagName === "INPUT") campo.addEventListener("keydown", (e) => { if (e.key === "Enter") siguiente.click(); });
    siguiente.onclick = () => {
      const valor = campo.value.trim();
      if (!valor) return avisar("Escribe tu respuesta, o toca «No aplica».");
      if (p.tipo === "correo" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) return avisar("Revisa el correo.");
      responder(p.id, valor);
      avanzar(i);
    };
  }
}

function pantallaRevision() {
  const filas = DS160_SECCIONES.map(([clave, nombre]) => {
    const lista = DS160_PREGUNTAS.filter((p) => p.seccion === clave);
    const hechas = lista.filter((p) => respondida(p.id)).length;
    const primera = DS160_PREGUNTAS.findIndex((p) => p.seccion === clave && !respondida(p.id));
    const inicio = DS160_PREGUNTAS.findIndex((p) => p.seccion === clave);
    return `<li><span><b>${escapar(nombre)}</b><br><small>${hechas} de ${lista.length}</small></span>
      ${hechas === lista.length ? `<span class="ds-ok">Completa</span>` : `<span class="ds-falta">Faltan ${lista.length - hechas}</span>`}
      <button class="ds-texto subrayado" data-ir="${primera === -1 ? inicio : primera}">${hechas === lista.length ? "Revisar" : "Completar"}</button></li>`;
  }).join("");
  const faltan = DS160_PREGUNTAS.length - cuantasRespondidas();
  contenido.innerHTML = `
    <h1>${faltan ? "Casi listo" : "Todo respondido"}</h1>
    <p class="ds-ayuda">${faltan ? `Te faltan ${faltan} preguntas. Puedes enviarlo así y completarlo con tu asesora, o terminarlo ahora.` : "Revisa cualquier parte si quieres y luego envíaselo a tu asesora."}</p>
    <ul class="ds-lista-secciones">${filas}</ul>
    <p class="ds-aviso">${AVISO_PAGO}</p>
    <p class="ds-error" id="ds-error" role="alert" hidden></p>
    <button class="ds-boton ancho rojo" id="ds-enviar">Enviar a mi asesora</button>
    <button class="ds-texto" id="ds-inicio" style="margin-top:12px;">Volver al inicio</button>`;
  contenido.querySelectorAll("[data-ir]").forEach((b) => { b.onclick = () => pantallaPregunta(Number(b.dataset.ir)); });
  document.getElementById("ds-inicio").onclick = pantallaInicio;
  document.getElementById("ds-enviar").onclick = async (e) => {
    if (enviando || estado.enviado || !sesionActiva()) return;
    enviando = true;
    contenido.inert = true;
    const boton = e.currentTarget;
    const error = document.getElementById("ds-error");
    boton.disabled = true;
    boton.textContent = "Enviando…";
    if (!estado.guardando) estado.pendiente = true;
    const guardado = await guardar();
    if (invalidada || estado.enviado) {
      enviando = false;
      contenido.inert = false;
      return;
    }
    let r = null;
    try { r = guardado ? await llamar("ds160_enviar") : null; } catch (err) { r = null; }
    enviando = false;
    contenido.inert = false;
    if (invalidada) return;
    if (!r?.ok && r?.error !== "ya_enviado") {
      boton.disabled = false;
      boton.textContent = "Enviar a mi asesora";
      error.textContent = "No se pudo enviar. Revisa tu conexión e inténtalo otra vez.";
      error.hidden = false;
      return;
    }
    estado.enviado = true;
    pantallaEnviado();
  };
}

function pantallaEnviado() {
  indicador.textContent = "";
  contenido.innerHTML = `
    <div class="ds-sello" aria-hidden="true">✓</div>
    <h1>Formulario enviado</h1>
    <p class="ds-ayuda">Tu asesora ya tiene tus respuestas y te va a escribir si necesita algo más. Si quieres cambiar algo, pídeselo por WhatsApp.</p>
    <p class="ds-aviso">Recuerda: tu proceso empieza cuando se confirme el pago de los honorarios.</p>
    <a class="ds-boton ancho" href="expediente.html" style="display:grid;place-items:center;text-decoration:none;">Ir a mi expediente</a>`;
}

function pantallaError() {
  contenido.innerHTML = `
    <h1>Todavía no tienes formulario</h1>
    <p class="ds-ayuda">Tu asesora te lo envía a tu correo después de tu consulta. Si ya te llegó, ábrelo desde el botón del correo.</p>
    <a class="ds-boton ancho" href="expediente.html" style="display:grid;place-items:center;text-decoration:none;">Ir a mi expediente</a>`;
}

async function iniciar() {
  if (!SESION) { location.href = "expediente.html"; return; }
  let r;
  try { r = await llamar("ds160_ver"); } catch (e) {
    if (invalidada) return;
    contenido.innerHTML = `<h1>No pudimos abrir el formulario</h1>
      <p class="ds-ayuda" role="alert">Revisa tu conexión y vuelve a intentarlo.</p>
      <button class="ds-boton ancho" type="button">Volver a intentar</button>
      <a class="ds-texto" href="expediente.html">Volver a mi expediente</a>`;
    contenido.querySelector("button").onclick = () => location.reload();
    return;
  }
  if (!r?.ok) return pantallaError();
  estado.nombre = r.nombre || "";
  estado.respuestas = r.respuestas && typeof r.respuestas === "object" ? r.respuestas : {};
  if (r.estado === "enviado") { estado.enviado = true; return pantallaEnviado(); }
  pantallaInicio();
}

iniciar();
