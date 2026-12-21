// formulario-largo.js — el cliente llena un formulario largo de su
// expediente (DS-260, I-130…). Cuál, lo dice <body data-formulario="…">;
// las preguntas vienen de <tipo>-preguntas.js (ver formularios-comun.js).
//
// Mismo camino que el DS-160 (ds160.js): entra con la sesión de su
// expediente, una pregunta por pantalla, se guarda solo y al final lo envía
// a su asesora. Lo nuevo:
//   · preguntas que salen solo si aplican (pareja si está casado, hijos si
//     tiene, trabajos si trabajó);
//   · listas con fechas (direcciones desde los 16, trabajos de 5 años): con
//     su fecha de nacimiento le decimos desde qué día exacto empezar y le
//     avisamos si quedó un hueco entre fechas;
//   · lista de hijos con nombre y fecha de nacimiento.
//
// Formato de cada respuesta (por id de pregunta):
//   texto/fecha: "…" · sí/no y opciones: { v, det } · { na: true } = no aplica
//   historial: { items: [{ desde: "YYYY-MM", hasta: "YYYY-MM" | "actual", ...campos }] }
//   personas:  { items: [{ nombre, nacimiento: "YYYY-MM-DD" }] }

const contenido = document.getElementById("ds-contenido");
const indicador = document.getElementById("ds-guardado");
const CLAVE_SESION = "tvl-expediente-sesion";
const TIPO = document.body.dataset.formulario;
const F = FORMULARIOS_LARGOS[TIPO];
// Descartar respaldos antiguos sin identidad; el borrador solo vive en memoria.
for (const tipo of ["ds160", "ds260", "i130"]) {
  try { localStorage.removeItem(`tvl-${tipo}-respaldo`); } catch (e) { /* almacenamiento bloqueado */ }
}
const FUNCION = `${SUPABASE_FUNCTIONS_URL}/visas-expediente`;

function leerSesion() {
  try { return localStorage.getItem(CLAVE_SESION); } catch (e) { return null; }
}
const SESION = leerSesion();

const estado = { respuestas: {}, nombre: "", enviado: false, guardando: null, pendiente: false };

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

// ---------- qué preguntas aplican ----------

const visibles = () => F.preguntas.filter((p) => formAplica(p, estado.respuestas));
const preguntaPorId = (id) => F.preguntas.find((p) => p.id === id);
const respondida = (p) => {
  const r = estado.respuestas[p.id];
  if (r === undefined) return false;
  if (["historial", "personas"].includes(p.tipo)) return Boolean(r?.na || r?.items?.length);
  return true;
};
const cuantasRespondidas = () => visibles().filter(respondida).length;

// ---------- guardar ----------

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
        r = await llamar(`${TIPO}_guardar`, { respuestas: estado.respuestas, respondidas: cuantasRespondidas(), total: visibles().length });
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

function cabecera(p) {
  const lista = visibles();
  const enSeccion = lista.filter((x) => x.seccion === p.seccion);
  const posicion = enSeccion.indexOf(p) + 1;
  const nombreSeccion = F.secciones.find(([k]) => k === p.seccion)?.[1] ?? "";
  const avance = Math.round((cuantasRespondidas() / lista.length) * 100);
  return `
    <div class="ds-cabeza">
      <div class="ds-seccion"><span>${escapar(nombreSeccion)} · ${posicion} de ${enSeccion.length}</span><span>${avance}%</span></div>
      <div class="ds-avance" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${avance}"><div style="width:${avance}%"></div></div>
    </div>`;
}

function pantallaInicio() {
  const hechas = cuantasRespondidas();
  const total = visibles().length;
  contenido.innerHTML = `
    <h1>${estado.nombre ? `Hola, ${escapar(estado.nombre)}` : escapar(F.titulo)}</h1>
    <p class="ds-ayuda">${escapar(F.intro)} Son unas ${total} preguntas en ${F.secciones.length} partes. Se guarda solo: si te falta algún dato, puedes dejarlo y seguir otro día.</p>
    <div class="ds-tarjeta">
      <p style="margin:0 0 14px;">${hechas ? `Llevas <b>${hechas} de ${total}</b> respuestas.` : escapar(F.consejo)}</p>
      <button class="ds-boton ancho" id="ds-empezar">${hechas ? "Seguir donde lo dejé" : "Empezar"}</button>
      ${hechas ? `<button class="ds-texto subrayado" id="ds-revisar" style="margin-top:12px;">Ver mis respuestas por partes</button>` : ""}
    </div>`;
  document.getElementById("ds-empezar").onclick = () => {
    const siguiente = visibles().find((p) => !respondida(p));
    siguiente ? pantallaPregunta(siguiente.id) : pantallaRevision();
  };
  document.getElementById("ds-revisar")?.addEventListener("click", pantallaRevision);
}

// La siguiente que aplica, ya con la respuesta nueva en cuenta.
function avanzar(id) {
  const lista = visibles();
  const orden = F.preguntas.findIndex((p) => p.id === id);
  const siguiente = lista.find((p) => F.preguntas.indexOf(p) > orden);
  siguiente ? pantallaPregunta(siguiente.id) : pantallaRevision();
}

function atras(id) {
  const lista = visibles();
  const orden = F.preguntas.findIndex((p) => p.id === id);
  const anterior = [...lista].reverse().find((p) => F.preguntas.indexOf(p) < orden);
  anterior ? pantallaPregunta(anterior.id) : pantallaInicio();
}

function pantallaPregunta(id) {
  const p = preguntaPorId(id);
  if (p.tipo === "historial") return pantallaHistorial(p);
  if (p.tipo === "personas") return pantallaPersonas(p);
  const previa = estado.respuestas[p.id];
  const valorPrevio = previa && typeof previa === "object" ? previa.v : undefined;
  const detallePrevio = previa && typeof previa === "object" ? previa.det || "" : "";
  const textoPrevio = typeof previa === "string" ? previa : "";
  const esPrimera = visibles()[0]?.id === p.id;

  let control = "";
  if (p.tipo === "si_no") {
    control = `<div class="ds-opciones ds-sino">
      <button class="ds-opcion${valorPrevio === "si" ? " elegida" : ""}" data-valor="si">Sí</button>
      <button class="ds-opcion${valorPrevio === "no" ? " elegida" : ""}" data-valor="no">No</button></div>`;
  } else if (p.tipo === "varias") {
    const marcadas = Array.isArray(previa?.v) ? previa.v : [];
    control = `<div class="ds-opciones">${p.opciones.map((o) => `<button class="ds-opcion ds-varias${marcadas.includes(o) ? " elegida" : ""}" data-valor="${escapar(o)}" aria-pressed="${marcadas.includes(o)}">${escapar(o)}</button>`).join("")}</div>`;
  } else if (p.tipo === "opciones") {
    control = `<div class="ds-opciones">${p.opciones.map((o) => `<button class="ds-opcion${valorPrevio === o ? " elegida" : ""}" data-valor="${escapar(o)}">${escapar(o)}</button>`).join("")}</div>`;
  } else {
    const largo = ["direccion", "lista"].includes(p.tipo);
    const tipoInput = { fecha: "date", telefono: "tel", correo: "email" }[p.tipo] || "text";
    const modo = { telefono: "tel", correo: "email" }[p.tipo] || "text";
    control = largo
      ? `<textarea class="ds-campo" id="ds-valor" rows="4">${escapar(textoPrevio)}</textarea>`
      : `<input class="ds-campo" id="ds-valor" type="${tipoInput}" inputmode="${modo}" autocomplete="off" value="${escapar(textoPrevio)}"${p.tipo === "fecha" && !p.futura ? ` max="${hoyIso()}"` : ""} />`;
  }

  contenido.innerHTML = `
    ${cabecera(p)}
    <h1>${escapar(p.texto)}</h1>
    ${p.ayuda ? `<p class="ds-ayuda">${escapar(p.ayuda)}</p>` : ""}
    ${control}
    <div id="ds-detalle" hidden>
      <label class="ds-detalle-etiqueta" for="ds-det">${escapar(p.si_si || "Especifica")}</label>
      <textarea class="ds-campo" id="ds-det" rows="3">${escapar(detallePrevio)}</textarea>
    </div>
    <p class="ds-error" id="ds-error" role="alert" hidden></p>
    <div class="ds-acciones">
      <button class="ds-texto" id="ds-atras">${esPrimera ? "Inicio" : "← Atrás"}</button>
      <span>
        ${["si_no", "opciones", "varias"].includes(p.tipo) || p.obligatoria ? "" : `<button class="ds-texto subrayado" id="ds-na" style="margin-right:14px;">No aplica</button>`}
        <button class="ds-boton" id="ds-siguiente" hidden>Siguiente</button>
      </span>
    </div>`;

  const error = document.getElementById("ds-error");
  const avisar = (t) => { error.textContent = t; error.hidden = false; };
  const caja = document.getElementById("ds-detalle");
  const siguiente = document.getElementById("ds-siguiente");
  let elegido = valorPrevio;

  document.getElementById("ds-atras").onclick = () => atras(p.id);
  document.getElementById("ds-na")?.addEventListener("click", () => { responder(p.id, { na: true }); avanzar(p.id); });

  const mostrarDetalle = () => {
    caja.hidden = false;
    siguiente.hidden = false;
    document.getElementById("ds-det").focus();
  };

  if (p.tipo === "varias") {
    siguiente.hidden = false;
    contenido.querySelectorAll(".ds-opcion").forEach((b) => {
      b.onclick = () => {
        const activa = !b.classList.contains("elegida");
        b.classList.toggle("elegida", activa);
        b.setAttribute("aria-pressed", activa);
        error.hidden = true;
      };
    });
    siguiente.onclick = () => {
      const v = [...contenido.querySelectorAll(".ds-opcion.elegida")].map((b) => b.dataset.valor);
      if (!v.length) return avisar("Marca al menos una.");
      responder(p.id, { v });
      avanzar(p.id);
    };
  } else if (p.tipo === "si_no" || p.tipo === "opciones") {
    contenido.querySelectorAll(".ds-opcion").forEach((b) => {
      b.onclick = () => {
        elegido = b.dataset.valor;
        contenido.querySelectorAll(".ds-opcion").forEach((x) => x.classList.toggle("elegida", x === b));
        error.hidden = true;
        if (p.tipo === "si_no" && elegido === "si" && p.si_si) return mostrarDetalle();
        caja.hidden = true;
        siguiente.hidden = true;
        responder(p.id, { v: elegido });
        avanzar(p.id);
      };
    });
    if (p.tipo === "si_no" && valorPrevio === "si" && p.si_si) mostrarDetalle();
    siguiente.onclick = () => {
      const det = document.getElementById("ds-det").value.trim();
      if (!det) return avisar("Escribe los detalles para que tu asesora los tenga.");
      responder(p.id, { v: elegido, det });
      avanzar(p.id);
    };
  } else {
    const campo = document.getElementById("ds-valor");
    siguiente.hidden = false;
    campo.focus();
    if (campo.tagName === "INPUT") campo.addEventListener("keydown", (e) => { if (e.key === "Enter") siguiente.click(); });
    siguiente.onclick = () => {
      const valor = campo.value.trim();
      if (!valor) return avisar(p.obligatoria ? "Necesitamos esta fecha para ayudarte con las demás." : "Escribe tu respuesta, o toca «No aplica».");
      if (p.tipo === "correo" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) return avisar("Revisa el correo.");
      if (p.tipo === "fecha" && ((!p.futura && valor > hoyIso()) || valor < "1900-01-01" || valor > "2100-12-31")) return avisar("Revisa la fecha.");
      responder(p.id, valor);
      avanzar(p.id);
    };
  }
}

// ---------- listas con fechas ----------

function hoyIso() {
  const h = new Date();
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-${String(h.getDate()).padStart(2, "0")}`;
}

function selectorMes(nombre, valor, anioMinimo) {
  const [a, m] = valor && valor !== "actual" ? valor.split("-").map(Number) : [0, 0];
  const anioActual = new Date().getFullYear();
  const anios = [];
  for (let x = anioActual; x >= Math.min(anioMinimo, anioActual); x--) anios.push(x);
  return `
    <div class="ds-mes">
      <select class="ds-campo" data-mes="${nombre}" aria-label="Mes">
        <option value="">Mes</option>
        ${MESES_FORM.map((t, i) => `<option value="${i + 1}"${m === i + 1 ? " selected" : ""}>${t[0].toUpperCase() + t.slice(1)}</option>`).join("")}
      </select>
      <select class="ds-campo" data-anio="${nombre}" aria-label="Año">
        <option value="">Año</option>
        ${anios.map((x) => `<option value="${x}"${a === x ? " selected" : ""}>${x}</option>`).join("")}
      </select>
    </div>`;
}

function leerMes(form, nombre) {
  const m = form.querySelector(`[data-mes="${nombre}"]`).value;
  const a = form.querySelector(`[data-anio="${nombre}"]`).value;
  return m && a ? `${a}-${String(m).padStart(2, "0")}` : "";
}

function pantallaHistorial(p) {
  const items = () => [...(estado.respuestas[p.id]?.items || [])].sort((x, y) => (x.desde || "").localeCompare(y.desde || ""));
  const inicio = formInicio(p, estado.respuestas);
  const anioMinimo = inicio ? Number(inicio.ym.slice(0, 4)) - 1 : new Date().getFullYear() - 60;
  const esPrimera = visibles()[0]?.id === p.id;

  const guia = !inicio ? "Empieza por la más vieja y sigue hasta hoy."
    : p.desde === "16" ? `Empieza por dónde vivías el <b>${formFecha(inicio.fecha)}</b>, cuando cumpliste 16, y sigue hasta hoy. Si te mudaste muchas veces, pon cada lugar con sus fechas.`
    : `Desde <b>${formMes(inicio.ym)}</b> hasta hoy. ${escapar(p.guia || "")}`;

  const pintar = (editando = null) => {
    const lista = items();
    const huecos = formHuecos(lista, inicio?.ym);
    const titulo = (i) => i[p.campos[0][0]] || "Sin nombre";
    const tarjetas = lista.map((i, n) => `
      <div class="ds-item">
        <div class="ds-item-texto"><b>${escapar(titulo(i))}</b><small>${escapar(formMes(i.desde))} – ${escapar(formMes(i.hasta))}</small></div>
        <button class="ds-texto subrayado" data-editar="${n}">Cambiar</button>
      </div>`).join("");
    const cobertura = !lista.length ? ""
      : huecos.length ? `<p class="ds-hueco"><b>Te falta:</b> ${huecos.map((h) => `de ${formMes(h.desde)} a ${formMes(h.hasta)}`).join("; ")}.${p.hueco ? ` ${escapar(p.hueco)}` : ""}</p>`
      : inicio ? `<p class="ds-cubierto">✓ Cubre desde ${formMes(inicio.ym)} hasta hoy.</p>` : "";

    contenido.innerHTML = `
      ${cabecera(p)}
      <h1>${escapar(p.texto)}</h1>
      <p class="ds-ayuda">${guia}</p>
      ${tarjetas ? `<div class="ds-items">${tarjetas}</div>` : ""}
      ${cobertura}
      ${editando !== null ? formularioItem(editando) : `<button class="ds-boton-agregar" id="ds-agregar">＋ ${lista.length ? `Agregar otro ${p.nombre_item === "dirección" ? "lugar" : p.nombre_item}` : `Agregar ${p.nombre_item === "dirección" ? "la primera dirección" : `el primer ${p.nombre_item}`}`}</button>`}
      <p class="ds-error" id="ds-error" role="alert" hidden></p>
      <div class="ds-acciones">
        <button class="ds-texto" id="ds-atras">${esPrimera ? "Inicio" : "← Atrás"}</button>
        <button class="ds-boton" id="ds-siguiente"${editando !== null ? " hidden" : ""}>Siguiente</button>
      </div>`;

    document.getElementById("ds-atras").onclick = () => atras(p.id);
    contenido.querySelectorAll("[data-editar]").forEach((b) => { b.onclick = () => pintar(Number(b.dataset.editar)); });
    document.getElementById("ds-agregar")?.addEventListener("click", () => pintar(-1));
    document.getElementById("ds-siguiente").onclick = () => {
      if (!items().length) {
        const e = document.getElementById("ds-error");
        e.textContent = `Agrega al menos ${p.nombre_item === "dirección" ? "una dirección" : `un ${p.nombre_item}`}.`;
        e.hidden = false;
        return;
      }
      avanzar(p.id);
    };
    if (editando !== null) prepararFormulario(editando, lista, huecos);
  };

  // n = -1 para uno nuevo; si no, el índice en la lista ordenada.
  const formularioItem = (n) => {
    const lista = items();
    const item = n >= 0 ? lista[n] : {};
    const huecos = formHuecos(lista, inicio?.ym);
    const desdeSugerido = item.desde || (lista.length ? huecos[0]?.desde : inicio?.ym) || "";
    return `
      <form class="ds-item-form" id="ds-item-form" novalidate>
        ${p.campos.map(([k, etiqueta, tipo]) => `
          <label class="ds-detalle-etiqueta" for="ds-c-${k}">${escapar(etiqueta)}</label>
          ${tipo === "largo"
            ? `<textarea class="ds-campo" id="ds-c-${k}" data-campo="${k}" rows="3">${escapar(item[k] || "")}</textarea>`
            : `<input class="ds-campo" id="ds-c-${k}" data-campo="${k}" type="${tipo === "tel" ? "tel" : "text"}" inputmode="${tipo === "tel" ? "tel" : "text"}" autocomplete="off" value="${escapar(item[k] || "")}" />`}`).join("")}
        <span class="ds-detalle-etiqueta">Desde</span>
        ${selectorMes("desde", desdeSugerido, anioMinimo)}
        <span class="ds-detalle-etiqueta">Hasta</span>
        <label class="ds-check"><input type="checkbox" id="ds-hoy"${item.hasta === "actual" ? " checked" : ""} /> ${escapar(p.hasta_hoy)}</label>
        <div id="ds-hasta-caja"${item.hasta === "actual" ? " hidden" : ""}>${selectorMes("hasta", item.hasta, anioMinimo)}</div>
        <div class="ds-item-botones">
          ${n >= 0 ? `<button type="button" class="ds-texto subrayado ds-quitar" id="ds-quitar">Quitar</button>` : `<button type="button" class="ds-texto" id="ds-cancelar">Cancelar</button>`}
          <button type="submit" class="ds-boton">Guardar</button>
        </div>
      </form>`;
  };

  const prepararFormulario = (n, lista) => {
    const form = document.getElementById("ds-item-form");
    const error = document.getElementById("ds-error");
    const avisar = (t) => { error.textContent = t; error.hidden = false; };
    const hoy = document.getElementById("ds-hoy");
    hoy.onchange = () => { document.getElementById("ds-hasta-caja").hidden = hoy.checked; };
    form.querySelector("[data-campo]")?.focus();
    document.getElementById("ds-cancelar")?.addEventListener("click", () => pintar());
    document.getElementById("ds-quitar")?.addEventListener("click", () => {
      const nueva = lista.filter((_, i) => i !== n);
      responder(p.id, { items: nueva });
      pintar();
    });
    form.onsubmit = (e) => {
      e.preventDefault();
      const item = {};
      form.querySelectorAll("[data-campo]").forEach((c) => { item[c.dataset.campo] = c.value.trim(); });
      if (!item[p.campos[0][0]]) return avisar(`Escribe ${p.campos[0][1].toLowerCase()}.`);
      item.desde = leerMes(form, "desde");
      if (!item.desde) return avisar("Elige el mes y el año de «Desde».");
      item.hasta = hoy.checked ? "actual" : leerMes(form, "hasta");
      if (!item.hasta) return avisar(`Elige el mes y el año de «Hasta», o marca «${p.hasta_hoy}».`);
      if (item.hasta !== "actual" && item.hasta < item.desde) return avisar("«Hasta» no puede ser antes de «Desde».");
      if (item.desde > hoyIso().slice(0, 7)) return avisar("«Desde» no puede ser una fecha que no ha llegado.");
      const nueva = n >= 0 ? lista.map((x, i) => (i === n ? item : x)) : [...lista, item];
      responder(p.id, { items: nueva });
      pintar();
    };
  };

  pintar(items().length ? null : -1);
}

function pantallaPersonas(p) {
  const items = () => [...(estado.respuestas[p.id]?.items || [])];
  const esPrimera = visibles()[0]?.id === p.id;

  const pintar = (editando = null) => {
    const lista = items();
    const item = editando !== null && editando >= 0 ? lista[editando] : {};
    contenido.innerHTML = `
      ${cabecera(p)}
      <h1>${escapar(p.texto)}</h1>
      <p class="ds-ayuda">${escapar(p.ayuda || "Pon cada uno con su nombre completo y su fecha de nacimiento.")}</p>
      ${lista.length ? `<div class="ds-items">${lista.map((i, n) => `
        <div class="ds-item">
          <div class="ds-item-texto"><b>${escapar(i.nombre)}</b><small>${escapar(formFecha(i.nacimiento))}${i.hijastro ? " · hijastro/a" : ""}</small></div>
          <button class="ds-texto subrayado" data-editar="${n}">Cambiar</button>
        </div>`).join("")}</div>` : ""}
      ${editando !== null ? `
        <form class="ds-item-form" id="ds-item-form" novalidate>
          <label class="ds-detalle-etiqueta" for="ds-p-nombre">Nombre completo</label>
          <input class="ds-campo" id="ds-p-nombre" type="text" autocomplete="off" value="${escapar(item.nombre || "")}" />
          <label class="ds-detalle-etiqueta" for="ds-p-nac">Fecha de nacimiento</label>
          <input class="ds-campo" id="ds-p-nac" type="date" max="${hoyIso()}" value="${escapar(item.nacimiento || "")}" />
          ${p.hijastro ? `<label class="ds-check"><input type="checkbox" id="ds-p-hijastro"${item.hijastro ? " checked" : ""} /> Es hijastro o hijastra</label>` : ""}
          <div class="ds-item-botones">
            ${editando >= 0 ? `<button type="button" class="ds-texto subrayado ds-quitar" id="ds-quitar">Quitar</button>` : lista.length ? `<button type="button" class="ds-texto" id="ds-cancelar">Cancelar</button>` : "<span></span>"}
            <button type="submit" class="ds-boton">Guardar</button>
          </div>
        </form>` : `<button class="ds-boton-agregar" id="ds-agregar">＋ ${lista.length ? "Agregar otro" : `Agregar el primero`}</button>`}
      <p class="ds-error" id="ds-error" role="alert" hidden></p>
      <div class="ds-acciones">
        <button class="ds-texto" id="ds-atras">${esPrimera ? "Inicio" : "← Atrás"}</button>
        <button class="ds-boton" id="ds-siguiente"${editando !== null ? " hidden" : ""}>Siguiente</button>
      </div>`;
    const error = document.getElementById("ds-error");
    const avisar = (t) => { error.textContent = t; error.hidden = false; };
    document.getElementById("ds-atras").onclick = () => atras(p.id);
    contenido.querySelectorAll("[data-editar]").forEach((b) => { b.onclick = () => pintar(Number(b.dataset.editar)); });
    document.getElementById("ds-agregar")?.addEventListener("click", () => pintar(-1));
    document.getElementById("ds-cancelar")?.addEventListener("click", () => pintar());
    document.getElementById("ds-quitar")?.addEventListener("click", () => {
      responder(p.id, { items: lista.filter((_, i) => i !== editando) });
      pintar();
    });
    document.getElementById("ds-siguiente").onclick = () => {
      if (!items().length) return avisar("Agrega al menos uno.");
      avanzar(p.id);
    };
    const form = document.getElementById("ds-item-form");
    if (form) {
      document.getElementById("ds-p-nombre").focus();
      form.onsubmit = (e) => {
        e.preventDefault();
        const nombre = document.getElementById("ds-p-nombre").value.trim();
        const nacimiento = document.getElementById("ds-p-nac").value;
        if (!nombre) return avisar("Escribe el nombre completo.");
        if (!nacimiento || nacimiento > hoyIso() || nacimiento < "1900-01-01") return avisar("Revisa la fecha de nacimiento.");
        const nuevo = { nombre, nacimiento };
        if (document.getElementById("ds-p-hijastro")?.checked) nuevo.hijastro = true;
        responder(p.id, { items: editando >= 0 ? lista.map((x, i) => (i === editando ? nuevo : x)) : [...lista, nuevo] });
        pintar();
      };
    }
  };
  pintar(items().length ? null : -1);
}

// ---------- revisar y enviar ----------

function pantallaRevision() {
  const lista = visibles();
  const filas = F.secciones.map(([clave, nombre]) => {
    const deSeccion = lista.filter((p) => p.seccion === clave);
    if (!deSeccion.length) return "";
    const hechas = deSeccion.filter(respondida).length;
    const primera = deSeccion.find((p) => !respondida(p)) || deSeccion[0];
    return `<li><span><b>${escapar(nombre)}</b><br><small>${hechas} de ${deSeccion.length}</small></span>
      ${hechas === deSeccion.length ? `<span class="ds-ok">Completa</span>` : `<span class="ds-falta">Faltan ${deSeccion.length - hechas}</span>`}
      <button class="ds-texto subrayado" data-ir="${primera.id}">${hechas === deSeccion.length ? "Revisar" : "Completar"}</button></li>`;
  }).join("");
  const faltan = lista.length - cuantasRespondidas();
  contenido.innerHTML = `
    <h1>${faltan ? "Casi listo" : "Todo respondido"}</h1>
    <p class="ds-ayuda">${faltan ? `Te faltan ${faltan} preguntas. Puedes enviarlo así y completarlo con tu asesora, o terminarlo ahora.` : "Revisa cualquier parte si quieres y luego envíaselo a tu asesora."}</p>
    <ul class="ds-lista-secciones">${filas}</ul>
    <p class="ds-error" id="ds-error" role="alert" hidden></p>
    <button class="ds-boton ancho rojo" id="ds-enviar">Enviar a mi asesora</button>
    <button class="ds-texto" id="ds-inicio" style="margin-top:12px;">Volver al inicio</button>`;
  contenido.querySelectorAll("[data-ir]").forEach((b) => { b.onclick = () => pantallaPregunta(b.dataset.ir); });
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
    try { r = guardado ? await llamar(`${TIPO}_enviar`) : null; } catch (err) { r = null; }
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
    <a class="ds-boton ancho" href="expediente.html" style="display:grid;place-items:center;text-decoration:none;">Ir a mi expediente</a>`;
}

function pantallaError() {
  contenido.innerHTML = `
    <h1>Todavía no tienes este formulario</h1>
    <p class="ds-ayuda">Tu asesora te lo envía a tu correo cuando llegue el momento. Si ya te llegó, ábrelo desde el botón del correo.</p>
    <a class="ds-boton ancho" href="expediente.html" style="display:grid;place-items:center;text-decoration:none;">Ir a mi expediente</a>`;
}

async function iniciar() {
  if (!SESION) { location.href = "expediente.html"; return; }
  let r;
  try { r = await llamar(`${TIPO}_ver`); } catch (e) {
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
