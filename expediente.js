// expediente.js — "Mi expediente": lo que ve el cliente que ya inició su proceso.
//
// Sin contraseña: pone su correo, le llega un enlace de un solo uso y el
// navegador guarda una sesión de 30 días. Todo pasa por la Edge Function
// visas-expediente, que revisa la sesión en cada pedido.

const CLAVE_SESION = "tvl-expediente-sesion";
const FUNCION = `${SUPABASE_FUNCTIONS_URL}/visas-expediente`;
const contenido = document.getElementById("exp-contenido");

const ESTADOS_PEDIDO = {
  pendiente: { texto: "Falta", clase: "falta" },
  entregado: { texto: "Enviado, en revisión", clase: "revision" },
  completado: { texto: "Listo", clase: "listo" },
};

function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function leerSesion() {
  try { return localStorage.getItem(CLAVE_SESION); } catch (e) { return null; }
}
function limpiarRespaldos() {
  for (const tipo of ["ds160", "ds260", "i130"]) {
    try { localStorage.removeItem(`tvl-${tipo}-respaldo`); } catch (e) { /* almacenamiento bloqueado */ }
  }
}
limpiarRespaldos();
let sesionVisible = leerSesion();

function verificarCambioSesion() {
  if (sesionVisible === leerSesion()) return;
  document.body.replaceChildren();
  location.replace("expediente.html");
}
window.addEventListener("storage", verificarCambioSesion);
window.addEventListener("pageshow", verificarCambioSesion);

function guardarSesion(valor) {
  limpiarRespaldos();
  try { valor ? localStorage.setItem(CLAVE_SESION, valor) : localStorage.removeItem(CLAVE_SESION); } catch (e) { /* sin memoria: pedirá el enlace otra vez */ }
  sesionVisible = leerSesion();
}

async function llamar(cuerpo) {
  const respuesta = await fetch(FUNCION, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
  });
  return respuesta.json().catch(() => ({ error: "error_interno" }));
}

function fechaBonita(iso) {
  const [a, m, d] = String(iso).split("-").map(Number);
  return new Intl.DateTimeFormat("es-DO", { weekday: "long", day: "numeric", month: "long" }).format(new Date(a, m - 1, d));
}
function horaBonita(hora) {
  const [h, m] = String(hora).split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h >= 12 ? "PM" : "AM"}`;
}
function dinero(monto, moneda) {
  return `${moneda === "USD" ? "US$" : "RD$"}${Number(monto || 0).toLocaleString("es-DO")}`;
}

// ---------- entrar ----------

function pantallaCorreo(aviso = "") {
  contenido.innerHTML = `
    <h1>Mi expediente</h1>
    <p class="subtitulo">Pon el correo que usaste con nosotros y te enviamos un enlace para entrar. No necesitas contraseña.</p>
    ${aviso ? `<p class="exp-aviso">${aviso}</p>` : ""}
    <form id="exp-form" class="exp-form" novalidate>
      <label class="campo-formulario"><span>Tu correo</span>
        <input id="exp-email" type="email" inputmode="email" autocomplete="email" placeholder="nombre@correo.com" required /></label>
      <p class="exp-error" id="exp-error" role="alert" hidden></p>
      <button class="boton-primario" type="submit">Enviarme el enlace</button>
    </form>
    <p class="exp-privacidad">El acceso al expediente está reservado para ti, las asesoras autorizadas y administración. En un dispositivo compartido, cierra tu sesión al terminar.</p>
  `;
  const form = document.getElementById("exp-form");
  form.onsubmit = async (evento) => {
    evento.preventDefault();
    const email = document.getElementById("exp-email").value.trim();
    const error = document.getElementById("exp-error");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      error.textContent = "Escribe un correo válido.";
      error.hidden = false;
      return;
    }
    const boton = form.querySelector("button");
    boton.disabled = true;
    boton.textContent = "Enviando…";
    await llamar({ accion: "pedir_enlace", email });
    contenido.innerHTML = `
      <h1>Revisa tu correo</h1>
      <p class="subtitulo">Si <b>${escapar(email)}</b> tiene un expediente con nosotros, te llegó un enlace para entrar. Sirve una sola vez y por 30 minutos.</p>
      <p class="exp-privacidad">¿No te llegó? Revisa el correo no deseado o <a href="https://wa.me/${WHATSAPP_NEGOCIO}" target="_blank" rel="noopener noreferrer">escríbenos por WhatsApp</a>.</p>
      <button class="boton-secundario" id="exp-otra-vez">Probar con otro correo</button>
    `;
    document.getElementById("exp-otra-vez").onclick = () => pantallaCorreo();
  };
}

async function entrarConEnlace(token, destino) {
  history.replaceState(null, "", location.pathname);
  contenido.innerHTML = `<p class="subtitulo">${["ds160", "ds260", "i130"].includes(destino) ? "Abriendo tu formulario…" : "Abriendo tu expediente…"}</p>`;
  const r = await llamar({ accion: "entrar", token });
  if (r.ok && r.sesion) {
    guardarSesion(r.sesion);
    // El correo del DS-160 lleva directo al formulario.
    if (destino === "ds160") { location.href = "ds160.html"; return; }
    if (["ds260", "i130"].includes(destino)) { location.href = `${destino}.html`; return; }
    return cargar();
  }
  pantallaCorreo("Ese enlace ya se usó o venció. Pide uno nuevo aquí abajo.");
}

// ---------- crear el expediente con el link de la asesora ----------

const ERRORES_INVITACION = {
  falta_nombre: "Escribe tu nombre completo, solo con letras.",
  correo_invalido: "Escribe un correo válido.",
  telefono_invalido: "Revisa tu número de WhatsApp.",
  demasiados_intentos: "Ya te enviamos varios correos. Revisa tu bandeja o pídele un link nuevo a tu asesora.",
  correo_no_enviado: "No pudimos enviarte el correo. Inténtalo de nuevo en un momento.",
};

function linkVencido() {
  contenido.innerHTML = `
    <h1>Este link ya no sirve</h1>
    <p class="subtitulo">Ya se usó o venció. Pídele uno nuevo a tu asesora por WhatsApp.</p>
    <p class="exp-privacidad">¿Ya creaste tu expediente? Entra con tu correo.</p>
    <button class="boton-secundario" id="exp-ir-entrar">Entrar con mi correo</button>
  `;
  document.getElementById("exp-ir-entrar").onclick = () => { history.replaceState(null, "", location.pathname); pantallaCorreo(); };
}

async function pantallaInvitacion(token) {
  contenido.innerHTML = `<p class="subtitulo">Cargando…</p>`;
  const r = await llamar({ accion: "invitacion_ver", token });
  if (!r.ok) return linkVencido();
  contenido.innerHTML = `
    <h1>Crea tu expediente</h1>
    <p class="subtitulo">Pon tus datos y te enviamos un correo para confirmar. No necesitas contraseña.</p>
    <form id="exp-form" class="exp-form" novalidate>
      <label class="campo-formulario"><span>Tu nombre completo</span>
        <input id="exp-nombre" type="text" autocomplete="name" autocapitalize="words" placeholder="Nombre y apellido" required /></label>
      <label class="campo-formulario"><span>Tu correo</span>
        <input id="exp-email" type="email" inputmode="email" autocomplete="email" placeholder="nombre@correo.com" required /></label>
      <label class="campo-formulario"><span>Tu WhatsApp</span>
        <input id="exp-telefono" type="tel" inputmode="tel" autocomplete="tel" placeholder="809 000 0000" /></label>
      <p class="exp-error" id="exp-error" role="alert" hidden></p>
      <button class="boton-primario" type="submit">Crear mi expediente</button>
    </form>
    <p class="exp-privacidad">El acceso al expediente está reservado para ti, las asesoras autorizadas y administración. En un dispositivo compartido, cierra tu sesión al terminar.</p>
  `;
  const form = document.getElementById("exp-form");
  form.onsubmit = async (evento) => {
    evento.preventDefault();
    const nombre = document.getElementById("exp-nombre").value.trim();
    const email = document.getElementById("exp-email").value.trim();
    const telefono = document.getElementById("exp-telefono").value.trim();
    const error = document.getElementById("exp-error");
    const avisar = (texto) => { error.textContent = texto; error.hidden = false; };
    if (nombre.length < 3) return avisar(ERRORES_INVITACION.falta_nombre);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return avisar(ERRORES_INVITACION.correo_invalido);
    error.hidden = true;
    const boton = form.querySelector("button");
    boton.disabled = true;
    boton.textContent = "Enviando…";
    const res = await llamar({ accion: "invitacion_registrar", token, nombre, email, telefono });
    if (!res.ok) {
      if (res.error === "invitacion_invalida") return linkVencido();
      boton.disabled = false;
      boton.textContent = "Crear mi expediente";
      return avisar(ERRORES_INVITACION[res.error] || "Algo salió mal. Inténtalo de nuevo.");
    }
    contenido.innerHTML = `
      <h1>Revisa tu correo</h1>
      <p class="subtitulo">Te enviamos un correo a <b>${escapar(email)}</b>. Toca el botón <b>Crear mi expediente</b> que viene ahí y listo.</p>
      <p class="exp-privacidad">¿No te llegó? Mira en correo no deseado o promociones. Si escribiste mal el correo, corrígelo aquí abajo.</p>
      <button class="boton-secundario" id="exp-otra-vez">Corregir mi correo</button>
    `;
    document.getElementById("exp-otra-vez").onclick = () => pantallaInvitacion(token);
  };
}

async function confirmarInvitacion(token) {
  history.replaceState(null, "", location.pathname);
  contenido.innerHTML = `<p class="subtitulo">Creando tu expediente…</p>`;
  const r = await llamar({ accion: "invitacion_confirmar", token });
  if (r.ok && r.sesion) {
    guardarSesion(r.sesion);
    return cargar();
  }
  // Puede que ya lo haya creado con un toque anterior: si la sesión sirve, entra.
  if (leerSesion()) return cargar();
  pantallaCorreo("Ese botón ya se usó o venció. Si ya creaste tu expediente, entra con tu correo aquí abajo.");
}

// ---------- ver ----------

async function cargar() {
  const sesion = leerSesion();
  if (!sesion) return pantallaCorreo();
  const r = await llamar({ accion: "ver", sesion });
  if (leerSesion() !== sesion) return;
  if (!r.ok) {
    if (leerSesion() === sesion) guardarSesion(null);
    return pantallaCorreo(r.error === "sesion_vencida" ? "Tu sesión venció. Pide un enlace nuevo." : "");
  }
  pintar(r);
}

function pintar(d) {
  const exp = d.expediente;
  const claves = Object.keys(d.etapas).filter((k) => k !== "cerrado");
  const actual = exp.etapa === "cerrado" ? claves.length : claves.indexOf(exp.etapa);
  const pendientes = d.pedidos.filter((p) => p.estado === "pendiente");
  const otros = d.pedidos.filter((p) => p.estado !== "pendiente");
  const pagos = d.citas.filter((c) => c.servicio === "proceso" && c.total);
  const citas = d.citas.filter((c) => !c.sin_agenda);
  const recibos = d.recibos || [];

  contenido.innerHTML = `
    <div class="exp-cabeza">
      <div>
        <p class="exp-numero">Expediente ${escapar(exp.numero)}</p>
        <h1>Hola, ${escapar(String(exp.nombre).split(" ")[0])}</h1>
      </div>
      <button class="exp-salir" id="exp-salir">Salir</button>
    </div>

    ${d.ds160 ? `
    <section class="exp-bloque exp-ds160">
      <h2>Formulario DS-160</h2>
      <p class="exp-vacio">${d.ds160.estado === "enviado"
        ? "Ya se lo enviaste a tu asesora. Si necesitas cambiar algo, pídeselo por WhatsApp."
        : d.ds160.respondidas ? `Llevas ${d.ds160.respondidas} de ${d.ds160.total} respuestas. Se guarda solo.` : "Tu asesora te lo envió. Puedes llenarlo con calma: se guarda solo."}</p>
      ${d.ds160.estado === "enviado" ? "" : `<a class="boton-primario exp-ds160-boton" href="ds160.html">${d.ds160.respondidas ? "Seguir llenando" : "Llenar mi formulario"}</a>`}
    </section>` : ""}

    ${(d.formularios || []).filter((f) => ["ds260", "i130"].includes(f.tipo)).map((f) => `
    <section class="exp-bloque exp-ds160">
      <h2>Formulario ${escapar(f.nombre)}</h2>
      <p class="exp-vacio">${f.estado === "enviado"
        ? "Ya se lo enviaste a tu asesora. Si necesitas cambiar algo, pídeselo por WhatsApp."
        : f.respondidas ? `Llevas ${f.respondidas} de ${f.total} respuestas. Se guarda solo.` : "Tu asesora te lo envió. Puedes llenarlo con calma: se guarda solo."}</p>
      ${f.estado === "enviado" ? "" : `<a class="boton-primario exp-ds160-boton" href="${f.tipo}.html">${f.respondidas ? "Seguir llenando" : "Llenar mi formulario"}</a>`}
    </section>`).join("")}

    ${d.proceso_pagado === false ? `
    <p class="exp-aviso-pago">Tu proceso empieza cuando se confirme el pago de los honorarios. Mientras tanto, tu información queda guardada y nada se envía a la embajada.</p>` : `
    <section class="exp-bloque">
      <h2>En qué va tu caso</h2>
      ${exp.etapa === "cerrado" ? `<p class="exp-cerrado">Tu caso está cerrado. Si necesitas algo, escríbenos.</p>` : ""}
      <ol class="exp-etapas">
        ${claves.map((k, i) => `<li class="${i < actual ? "hecha" : i === actual ? "actual" : ""}"><span>${escapar(d.etapas[k])}</span></li>`).join("")}
      </ol>
    </section>`}

    <section class="exp-bloque">
      <h2>Lo que tu asesora necesita ${pendientes.length ? `<span class="exp-cuenta">${pendientes.length}</span>` : ""}</h2>
      ${pendientes.length ? pendientes.map(tarjetaPedido).join("") : `<p class="exp-vacio">Por ahora no te falta nada. Te avisamos por correo si necesitamos algo.</p>`}
      ${otros.length ? `<details class="exp-otros"><summary>Enviados y listos (${otros.length})</summary>${otros.map(tarjetaPedido).join("")}</details>` : ""}
    </section>

    <section class="exp-bloque">
      <h2>Tus documentos</h2>
      ${d.documentos.length ? `<ul class="exp-docs">${d.documentos.map((doc) => `
        <li>
          <button class="exp-doc" data-doc="${doc.id}" data-tipo="${escapar(doc.tipo)}" data-nombre="${escapar(doc.nombre)}">
            <span class="exp-doc-icono">${doc.tipo === "application/pdf" ? "PDF" : "IMG"}</span>
            <span class="exp-doc-nombre">${escapar(doc.nombre)}</span>
            <small>${doc.subido_por === "asesora" ? "Te lo envió tu asesora" : "Lo enviaste tú"} · ${new Date(doc.created_at).toLocaleDateString("es-DO")}</small>
          </button>
        </li>`).join("")}</ul>` : `<p class="exp-vacio">Todavía no hay documentos.</p>`}
      <button type="button" class="boton-secundario exp-subir-libre" data-enviar="">Enviar otro documento</button>
    </section>

    ${pagos.length || recibos.length ? `
    <section class="exp-bloque">
      <h2>Tus pagos</h2>
      ${pagos.map((c) => {
        const falta = Math.max(0, Number(c.total) - Number(c.pagado || 0));
        return `<div class="exp-pago"><span>${escapar(c.tramite)}</span><b>${dinero(c.pagado, c.moneda)} de ${dinero(c.total, c.moneda)}</b>${falta ? `<small>Falta ${dinero(falta, c.moneda)}. El trámite se envía cuando el pago esté completo. Los honorarios no incluyen la tarifa consular de la embajada. Esa la pagas tú directamente cuando programes tu cita consular, y la embajada puede cambiarla.</small>` : `<small>Pago completo</small>`}</div>`;
      }).join("")}
      ${recibos.length ? `<div class="exp-recibos">${recibos.map((p) => `<a class="exp-cita" href="${escapar(p.enlace)}"><span>Recibo ${escapar(p.numero)} · ${dinero(p.monto, p.moneda)}</span><small>${new Date(p.fecha).toLocaleDateString("es-DO")} · Ver recibo o pedir factura fiscal</small></a>`).join("")}</div>` : ""}
    </section>` : ""}

    ${citas.length ? `
    <section class="exp-bloque">
      <h2>Tus citas</h2>
      ${citas.map((c) => `<a class="exp-cita" href="${escapar(c.enlace)}"><span>${escapar(fechaBonita(c.fecha).replace(/^./, (l) => l.toUpperCase()))} · ${horaBonita(c.hora)}</span><small>${c.servicio === "proceso" ? "Iniciar Proceso" : "Orientación"} · ${escapar(c.tramite)}${c.estado === "cancelada" ? " · cancelada" : ""}</small></a>`).join("")}
    </section>` : ""}

    <p class="exp-privacidad">El acceso al expediente está reservado para ti, las asesoras autorizadas y administración. En un dispositivo compartido, cierra tu sesión al terminar. Los enlaces para abrir documentos caducan en minutos.</p>
  `;

  document.getElementById("exp-salir").onclick = async () => {
    const sesion = leerSesion();
    guardarSesion(null);
    llamar({ accion: "salir", sesion }).catch(() => {
      if (!leerSesion()) pantallaCorreo("Sesión cerrada en este dispositivo. No se pudo confirmar el cierre en el servidor.");
    });
    pantallaCorreo("Saliste de tu expediente.");
  };
  contenido.querySelectorAll("[data-doc]").forEach((b) => { b.onclick = () => abrirDocumento(b); });
  contenido.querySelectorAll("[data-enviar]").forEach((boton) => {
    boton.onclick = async () => {
      const archivos = await window.enviarDocumentoGuiado({ pista: boton.dataset.pista || "", tipo: boton.dataset.tipoDoc || "" });
      if (archivos?.length) subir(archivos, boton, boton.dataset.enviar || null);
    };
  });
}

function tarjetaPedido(p) {
  const estado = ESTADOS_PEDIDO[p.estado] || ESTADOS_PEDIDO.pendiente;
  return `
    <div class="exp-pedido ${estado.clase}">
      <div class="exp-pedido-fila"><span class="exp-pedido-icono">${window.iconoDocumento ? window.iconoDocumento(p.tipo_doc) : ""}</span><b>${escapar(p.titulo)}</b><span class="exp-chip ${estado.clase}">${estado.texto}</span></div>
      ${p.detalle ? `<p>${escapar(p.detalle)}</p>` : ""}
      ${p.estado !== "completado" ? `<button type="button" class="${p.estado === "pendiente" ? "boton-primario" : "boton-secundario"} exp-subir" data-enviar="${p.id}" data-pista="${escapar(p.titulo)}" data-tipo-doc="${escapar(p.tipo_doc || "")}">${p.estado === "pendiente" ? "Enviar documento" : "Enviar otro"}</button>` : ""}
    </div>`;
}

function abrirDocumento(boton) {
  verDocumento(boton, () => llamar({ accion: "abrir_documento", sesion: leerSesion(), documento_id: boton.dataset.doc }));
}

// Visor de documentos dentro de la página. No abre pestañas antes de tener el enlace:
// en el iPhone la pestaña en blanco congela la página de atrás y el documento nunca llega.
async function verDocumento(boton, pedirUrl) {
  const nombre = boton.dataset.nombre || "Documento";
  const esPdf = boton.dataset.tipo === "application/pdf";
  const fondo = document.createElement("div");
  fondo.className = "modal-formulario-fondo visor-doc-fondo";
  fondo.innerHTML = `
    <div class="modal-formulario visor-doc" role="dialog" aria-modal="true">
      <div class="modal-formulario-cabecera"><div><h2></h2></div><button type="button" class="admin-boton-icono visor-doc-cerrar" data-cerrar title="Cerrar">×</button></div>
      <div class="visor-doc-cuerpo"><p class="exp-vacio">Abriendo…</p></div>
    </div>`;
  fondo.querySelector("h2").textContent = nombre;
  const cerrar = () => fondo.remove();
  fondo.onclick = (e) => { if (e.target === fondo) cerrar(); };
  fondo.querySelector("[data-cerrar]").onclick = cerrar;
  document.body.appendChild(fondo);
  const cuerpo = fondo.querySelector(".visor-doc-cuerpo");
  let r;
  try { r = await pedirUrl(); } catch { r = null; }
  if (!fondo.isConnected) return;
  if (!r?.ok || !r.url || !/^https:\/\//.test(r.url)) {
    cuerpo.innerHTML = `<p class="exp-vacio">No se pudo abrir el documento. Inténtalo de nuevo.</p>`;
    return;
  }
  cuerpo.innerHTML = "";
  if (!esPdf) {
    const img = document.createElement("img");
    img.className = "visor-doc-imagen";
    img.alt = nombre;
    img.src = r.url;
    cuerpo.appendChild(img);
  }
  const enlace = document.createElement("a");
  enlace.className = esPdf ? "boton-primario visor-doc-boton" : "boton-secundario visor-doc-boton";
  enlace.href = r.url;
  enlace.target = "_blank";
  enlace.rel = "noopener";
  enlace.textContent = esPdf ? "Abrir PDF" : "Abrir en grande";
  cuerpo.appendChild(enlace);
}

const ERRORES_SUBIDA = {
  tipo_no_permitido: "Solo se pueden enviar PDF o fotos (JPG, PNG, HEIC).",
  archivo_muy_grande: "El archivo pesa más de 10 MB. Prueba con una foto más liviana o un PDF más pequeño.",
  sesion_vencida: "Tu sesión venció. Vuelve a entrar con tu correo.",
  demasiados_documentos: "Tu expediente ya tiene muchos documentos. Escríbele a tu asesora por WhatsApp.",
};

async function subir(archivos, boton, pedidoId) {
  const textoOriginal = boton.textContent;
  const sesion = leerSesion();
  boton.classList.add("subiendo");
  boton.disabled = true;
  try {
    for (let n = 0; n < archivos.length; n++) {
      const archivo = archivos[n];
      boton.textContent = archivos.length > 1 ? `Enviando ${n + 1} de ${archivos.length}…` : "Enviando…";
      const tipo = archivo.type || (/\.heic$/i.test(archivo.name) ? "image/heic" : "");
      const pedido = await llamar({ accion: "subir", sesion, nombre: archivo.name, tipo, tamano: archivo.size, pedido_id: pedidoId });
      if (!pedido.ok) throw new Error(pedido.error || "error_interno");
      const subida = await fetch(pedido.url, { method: "PUT", headers: { "Content-Type": tipo, "x-upsert": "false" }, body: archivo });
      if (!subida.ok) throw new Error("subida_fallida");
      const listo = await llamar({ accion: "confirmar", sesion, ruta: pedido.ruta, nombre: archivo.name, tipo, tamano: archivo.size, pedido_id: pedidoId });
      if (!listo.ok) throw new Error(listo.error || "error_interno");
    }
    await cargar();
  } catch (e) {
    console.error(e);
    boton.classList.remove("subiendo");
    boton.disabled = false;
    boton.textContent = textoOriginal;
    alert(ERRORES_SUBIDA[e.message] || "No se pudo enviar el documento. Revisa tu conexión e inténtalo de nuevo.");
    await cargar();
  }
}

// ---------- arranque ----------

function arrancar() {
  const entrada = /[#&]entrar=([0-9a-f]{64})/.exec(location.hash);
  const destino = /[#&]ir=([a-z0-9]+)/.exec(location.hash)?.[1];
  const invitacion = /[#&]invitacion=([0-9a-f]{64})/.exec(location.hash);
  const confirmar = /[#&]confirmar=([0-9a-f]{64})/.exec(location.hash);
  if (entrada) entrarConEnlace(entrada[1], destino);
  else if (confirmar) confirmarInvitacion(confirmar[1]);
  else if (invitacion) pantallaInvitacion(invitacion[1]);
  else cargar();
}

// Si la página ya estaba abierta y se toca otro enlace de entrada, también entra.
window.addEventListener("hashchange", () => { if (/(entrar|confirmar|invitacion)=/.test(location.hash)) arrancar(); });
arrancar();
