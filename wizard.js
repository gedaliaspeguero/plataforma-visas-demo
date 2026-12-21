// Si el cliente viene del quiz de evaluación, su resultado se recupera de la
// sesión y viaja pegado a la cita para que la consultora lo vea al recibirla.
const parametrosEntrada = new URLSearchParams(window.location.search);
const vieneDeEvaluacion = parametrosEntrada.get("origen") === "evaluacion";

function leerDatoTemporal(clave) {
  try {
    const valor = sessionStorage.getItem(clave) || "";
    sessionStorage.removeItem(clave);
    return valor;
  } catch (e) {
    return "";
  }
}

// El servicio llega elegido desde la landing (?servicio=). Si alguien entra
// directo a agendar.html sin elegirlo, se le pregunta como primera pantalla:
// nunca se asume por él, porque cada servicio tiene su propio precio.
const servicioDeLaUrl = servicioPorId(parametrosEntrada.get("servicio"));

const estado = {
  catalogo: cargarCatalogo(),
  servicio: servicioDeLaUrl,
  servicioSolicitado: servicioDeLaUrl,
  pais: null,
  categoria: null,
  caso: null,
  // En qué punto va su proceso, y los datos que pide esa etapa. Viajan
  // pegados a la cita para que la asesora llegue con el caso ya buscado.
  etapa: null,
  datosCaso: {},
  grupoActual: 0,
  fecha: null,
  hora: null,
  nombre: (parametrosEntrada.get("nombre") || (vieneDeEvaluacion ? leerDatoTemporal("nombre_quiz_pendiente") : "")).slice(0, 120) || null,
  email: null,
  token: null,
  perfilQuiz: (parametrosEntrada.get("perfil") || (vieneDeEvaluacion ? leerDatoTemporal("perfil_quiz_pendiente") : "")).slice(0, 200) || null
};

// Cuando hay que preguntar el servicio, el wizard tiene un paso más.
const PREGUNTA_SERVICIO = servicioDeLaUrl === null;

// Sitio público sin pago en línea (config.demo.js): el recorrido termina en el
// resumen y "Agendar" abre WhatsApp con todo lo que la persona eligió, para
// que la asesora reciba el caso completo sin tener que preguntar.
// Reserva en la web (config.js): el cliente elige su horario y la cita queda
// esperando a que el equipo verifique el pago. Le gana al modo WhatsApp.
const MODO_SOLICITUD_WEB = !MODO_DEMO_PUBLICA && typeof RESERVA_WEB !== "undefined" && RESERVA_WEB === true;
const MODO_AGENDA_WHATSAPP = !MODO_SOLICITUD_WEB && typeof AGENDA_POR_WHATSAPP !== "undefined" && AGENDA_POR_WHATSAPP === true;

const PASOS_SOLICITUD_WEB = [
  "Eliges el día y la hora que te queden bien",
  "Pagas por transferencia y nos envías el comprobante por WhatsApp",
  "Verificamos tu pago y te confirmamos la cita",
  "Tienes tu consulta por videollamada con un asesor"
];

function duracionActual() {
  return duracionDelTramite(estado.servicio.id, estado.categoria?.nombre, estado.caso?.nombre);
}

const PASOS_POR_WHATSAPP = [
  "Nos envías tu caso por WhatsApp (ya va escrito)",
  "Un asesor te confirma el precio y el horario",
  "Pagas por transferencia y nos envías el comprobante",
  "Tienes tu consulta con el asesor"
];

function valorLegibleDelCampo(campo, valor) {
  if (campo.tipo === "opcion") {
    return campo.opciones.find((op) => op.valor === valor)?.texto || valor;
  }
  if ((campo.tipo === "fecha" || campo.tipo === "fecha-futura") && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [anio, mes, dia] = valor.split("-");
    return `${dia}/${mes}/${anio}`;
  }
  return valor;
}

function mensajeWhatsappDelCaso() {
  const lineas = [
    `Hola, quiero agendar: ${estado.servicio.nombre}.`,
    "",
    `País: ${estado.pais.nombre}`,
    `Motivo: ${estado.categoria.nombre}`,
    `Mi caso: ${estado.caso.nombre}`,
    `En qué punto voy: ${estado.etapa.nombre}`,
  ];
  estado.etapa.grupos
    .flatMap((g) => g.campos)
    .filter((campo) => estado.datosCaso[campo.id])
    .forEach((campo) => {
      lineas.push(`${campo.etiqueta}: ${valorLegibleDelCampo(campo, estado.datosCaso[campo.id])}`);
    });
  if (estado.perfilQuiz) lineas.push("", `Resultado de mi evaluación: ${estado.perfilQuiz}`);
  return lineas.join("\n");
}

function agendarPorWhatsapp() {
  const url = `https://wa.me/${WHATSAPP_NEGOCIO}?text=${encodeURIComponent(mensajeWhatsappDelCaso())}`;
  window.open(url, "_blank", "noopener");
}

function precioActual() {
  return precioDelCaso(estado.caso, estado.servicio.id, estado.etapa?.tarifaEspecial);
}

function reglaServicioActual() {
  return [estado.etapa, estado.caso, estado.categoria].find(
    (nivel) => nivel && nivel.servicioObligatorio
  ) || null;
}

function aplicarReglaServicio() {
  const regla = reglaServicioActual();
  estado.servicio = regla
    ? servicioPorId(regla.servicioObligatorio)
    : estado.servicioSolicitado;
}

function mensajeServicioActual() {
  return reglaServicioActual()?.mensajeServicio || "";
}

function avisoPrevioPagoActual() {
  return estado.caso?.avisoPrevioPago || "";
}

// En residencia la etapa se pregunta antes que el caso; en el resto, después.
function etapaVaPrimero() {
  return !!(estado.categoria && estado.categoria.etapaPrimero);
}

function pantallaTrasEtapaYCaso() {
  return estado.etapa.grupos.length ? "caso-datos" : "resumen";
}

function esPeticionFamiliarNueva(caso) {
  return caso && caso.id === "peticion-familiar-nueva";
}

function casosParaEtapaActual() {
  const casos = opcionesActivas(estado.categoria.casos);
  if (estado.categoria.id !== "residencia") return casos;
  if (estado.etapa?.id === "iniciar-peticion") return casos.filter(esPeticionFamiliarNueva);
  return casos.filter((caso) => !esPeticionFamiliarNueva(caso));
}

function etapaTieneCasoDisponible(etapa) {
  if (!etapaVaPrimero()) return true;
  const casos = opcionesActivas(estado.categoria.casos);
  return etapa.id === "iniciar-peticion"
    ? casos.some(esPeticionFamiliarNueva)
    : casos.some((caso) => !esPeticionFamiliarNueva(caso));
}

const historial = [];

function escapeHtml(valor) {
  const div = document.createElement("div");
  div.textContent = valor ?? "";
  return div.innerHTML;
}

function pantalla(nombre, empujarHistorial = true) {
  if (empujarHistorial) historial.push(nombre);
  const raiz = document.getElementById("pantalla");
  raiz.innerHTML = "";

  // "etapa" y sus pantallas de datos cuentan como un solo paso: son la misma
  // pregunta ("cuál es tu caso") partida en varias pantallas, y si el total
  // cambiara a mitad del camino la barra daría saltos raros.
  const base = {
    paises: 1, categorias: 2, "caso-datos": 4,
    casos: etapaVaPrimero() ? 4 : 3,
    etapa: etapaVaPrimero() ? 3 : 4,
    resumen: 5, fecha: 6, datos: MODO_SOLICITUD_WEB ? 7 : 6, pago: 6
  };
  // Por WhatsApp el recorrido termina en el resumen (no hay fecha ni pago).
  const totalPasos = (MODO_AGENDA_WHATSAPP ? 5 : MODO_SOLICITUD_WEB ? 7 : 6) + (PREGUNTA_SERVICIO ? 1 : 0);
  const pasoActual = nombre === "servicio"
    ? 1
    : base[nombre] && base[nombre] + (PREGUNTA_SERVICIO ? 1 : 0);

  if (pasoActual) {
    const progreso = document.createElement("div");
    progreso.className = "progreso";
    progreso.setAttribute("role", "progressbar");
    progreso.setAttribute("aria-label", "Progreso de la reserva");
    progreso.setAttribute("aria-valuemin", "1");
    progreso.setAttribute("aria-valuemax", String(totalPasos));
    progreso.setAttribute("aria-valuenow", String(pasoActual));
    const pasoTexto = `Paso ${pasoActual} de ${totalPasos}`;
    progreso.setAttribute("aria-valuetext", pasoTexto);
    const etiqueta = document.createElement("span");
    etiqueta.textContent = pasoTexto;
    etiqueta.setAttribute("aria-hidden", "true");
    progreso.appendChild(etiqueta);
    for (let i = 1; i <= totalPasos; i++) {
      const barra = document.createElement("div");
      barra.className = "progreso-paso" + (i <= pasoActual ? " activo" : "");
      barra.setAttribute("aria-hidden", "true");
      progreso.appendChild(barra);
    }
    raiz.appendChild(progreso);
  }

  if (pasoActual && historial.length > 1) {
    const volver = document.createElement("button");
    volver.className = "volver";
    volver.textContent = "‹ Atrás";
    volver.onclick = irAtras;
    raiz.appendChild(volver);
  }

  const contenido = document.createElement("div");
  contenido.className = "contenido";
  contenido.id = "contenido";
  raiz.appendChild(contenido);

  render[nombre]();
  requestAnimationFrame(() => {
    window.scrollTo(0, 0);
    const titulo = raiz.querySelector("h1");
    if (titulo) {
      titulo.tabIndex = -1;
      titulo.focus({ preventScroll: true });
    }
  });
}

function irAtras() {
  historial.pop();
  const anterior = historial[historial.length - 1];
  // Todas las pantallas de datos del caso se llaman igual, así que cuántas
  // quedan en el historial es lo que dice en cuál estamos al retroceder.
  if (anterior === "caso-datos") {
    estado.grupoActual = historial.filter((p) => p === "caso-datos").length - 1;
  }
  pantalla(anterior, false);
}

// ---------- Campos de los datos del caso ----------

const ESTILO_CAMPO =
  "padding:16px 18px; border:1.5px solid var(--gris-claro); border-radius:var(--radio);" +
  " font-size:16px; font-family:inherit; width:100%;";

function dibujarCampo(campo) {
  const caja = document.createElement("div");
  caja.style.display = "flex";
  caja.style.flexDirection = "column";
  caja.style.gap = "8px";

  const etiqueta = document.createElement("label");
  etiqueta.className = "opcion-detalle";
  etiqueta.style.fontWeight = "600";
  etiqueta.textContent = campo.etiqueta;
  etiqueta.setAttribute("for", "campo-" + campo.id);
  caja.appendChild(etiqueta);

  if (campo.tipo === "opcion") {
    const grupo = document.createElement("div");
    grupo.className = "opciones";
    grupo.id = "campo-" + campo.id;
    grupo.setAttribute("role", "radiogroup");
    grupo.setAttribute("aria-label", campo.etiqueta);
    campo.opciones.forEach((op) => {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = "opcion";
      boton.dataset.valor = op.valor;
      boton.setAttribute("role", "radio");
      const elegido = estado.datosCaso[campo.id] === op.valor;
      boton.setAttribute("aria-checked", elegido ? "true" : "false");
      if (elegido) boton.classList.add("elegida");
      boton.innerHTML = `<span class="opcion-titulo">${escapeHtml(op.texto)}</span>`;
      boton.onclick = () => {
        grupo.querySelectorAll(".opcion").forEach((b) => {
          b.classList.remove("elegida");
          b.setAttribute("aria-checked", "false");
        });
        boton.classList.add("elegida");
        boton.setAttribute("aria-checked", "true");
        estado.datosCaso[campo.id] = op.valor;
      };
      grupo.appendChild(boton);
    });
    caja.appendChild(grupo);
  } else {
    const entrada = document.createElement(campo.tipo === "parrafo" ? "textarea" : "input");
    entrada.id = "campo-" + campo.id;
    entrada.style.cssText = ESTILO_CAMPO;
    if (campo.tipo === "parrafo") {
      entrada.rows = 4;
    } else if (campo.tipo === "fecha" || campo.tipo === "fecha-futura") {
      entrada.type = "date";
      // Una fecha de nacimiento no puede ser futura; la de una cita en el
      // consulado, al revés, no puede estar en el pasado.
      if (campo.tipo === "fecha") entrada.max = hoyEnSantoDomingo();
      else entrada.min = hoyEnSantoDomingo();
    } else {
      entrada.type = "text";
      if (campo.tipo === "numero-caso") {
        entrada.autocapitalize = "characters";
        entrada.spellcheck = false;
        entrada.placeholder = ejemploNumeroCaso(campo.acepta[0]);
      }
    }
    // Se asigna por propiedad, nunca por HTML: el valor puede venir de algo
    // que el usuario escribió y no debe interpretarse como markup.
    entrada.value = estado.datosCaso[campo.id] ?? "";
    if (campo.opcional) etiqueta.append(" (opcional)");
    caja.appendChild(entrada);
  }

  if (campo.ayuda) {
    const ayuda = document.createElement("p");
    ayuda.className = "opcion-detalle";
    ayuda.style.margin = "0";
    ayuda.textContent = campo.ayuda;
    caja.appendChild(ayuda);
  }
  return caja;
}

function leerCampo(campo) {
  if (campo.tipo === "opcion") {
    const valor = estado.datosCaso[campo.id];
    if (!valor) return { ok: false, mensaje: "Elige una de las dos opciones." };
    return { ok: true, valor };
  }

  const entrada = document.getElementById("campo-" + campo.id);
  const valor = (entrada.value || "").trim();

  if (campo.tipo === "fecha") {
    if (!valor) return { ok: false, mensaje: "Falta la fecha de nacimiento." };
    if (valor > hoyEnSantoDomingo()) {
      return { ok: false, mensaje: "Esa fecha de nacimiento está en el futuro." };
    }
    return { ok: true, valor };
  }

  if (campo.tipo === "fecha-futura") {
    if (!valor) return { ok: false, mensaje: "Falta la fecha de tu cita." };
    if (valor < hoyEnSantoDomingo()) {
      return { ok: false, mensaje: "Esa fecha ya pasó. Revisa el día de tu cita." };
    }
    return { ok: true, valor };
  }

  if (campo.tipo === "numero-caso") {
    if (!valor && campo.opcional) return { ok: true, valor: "" };
    const revisado = validarNumeroCaso(valor, campo.acepta);
    if (!revisado.ok) {
      const formatos = campo.acepta.map(descripcionFormato).join(", o ");
      return {
        ok: false,
        mensaje: revisado.motivo === "vacio"
          ? "Falta el número. Debe empezar con " + formatos + "."
          : "Ese número no cuadra. Debe empezar con " + formatos + "."
      };
    }
    return { ok: true, valor: revisado.valor };
  }

  if (campo.tipo === "parrafo") {
    if (valor.length < 10) {
      return { ok: false, mensaje: "Cuéntanos un poco más, con unas pocas palabras basta." };
    }
    return { ok: true, valor: valor.slice(0, 1000) };
  }

  if (valor.length < 2) return { ok: false, mensaje: "Falta completar este dato." };
  return { ok: true, valor: valor.slice(0, 200) };
}

// Solo los números de caso se repiten en el resumen: son lo que la persona
// más fácil copia mal, y lo único que no puede corregir después por su cuenta.
function filasDatosCaso() {
  if (!estado.etapa) return "";
  return estado.etapa.grupos
    .flatMap((g) => g.campos)
    .filter((campo) => campo.tipo === "numero-caso" && estado.datosCaso[campo.id])
    .map(
      (campo) => `
        <div class="resumen-fila">
          <span class="resumen-etiqueta">${escapeHtml(campo.etiqueta)}</span>
          <span class="resumen-valor">${escapeHtml(estado.datosCaso[campo.id])}</span>
        </div>`
    )
    .join("");
}

function opcionesActivas(lista) {
  return lista.filter((o) => o.visible !== false).sort((a, b) => a.orden - b.orden);
}

function categoriaTieneCasosVisibles(categoria) {
  return opcionesActivas(categoria.casos).length > 0;
}

function paisTieneCategoriasVisibles(pais) {
  return pais.categorias.some(categoriaTieneCasosVisibles);
}

const render = {
  servicio() {
    const c = document.getElementById("contenido");
    c.innerHTML = `
      <h1>¿Cómo quieres que te ayudemos?</h1>
      <p class="subtitulo">Elige una. Puedes cambiarla más adelante con el botón Atrás.</p>
      <div class="opciones" id="lista-servicios"></div>
    `;
    const lista = document.getElementById("lista-servicios");
    SERVICIOS.forEach((servicio) => {
      const boton = document.createElement("button");
      boton.className = "opcion";
      boton.innerHTML = `
        <span class="opcion-titulo">${servicio.nombre}</span>
        <span class="opcion-detalle">${servicio.resumen}</span>
      `;
      boton.onclick = () => {
        estado.servicio = servicio;
        estado.servicioSolicitado = servicio;
        pantalla("paises");
      };
      lista.appendChild(boton);
    });
  },

  paises() {
    const c = document.getElementById("contenido");
    c.innerHTML = `
      <h1>¿Para qué país es tu trámite?</h1>
      <p class="subtitulo">Elige el país al que quieres viajar o donde tienes tu caso.</p>
      <div class="opciones" id="lista-paises"></div>
    `;
    const lista = document.getElementById("lista-paises");
    opcionesActivas(estado.catalogo).filter(paisTieneCategoriasVisibles).forEach((pais) => {
      const boton = document.createElement("button");
      boton.className = "opcion";
      boton.innerHTML = `<span class="opcion-titulo">${pais.nombre}</span>`;
      boton.onclick = () => {
        estado.pais = pais;
        estado.categoria = null;
        estado.caso = null;
        pantalla("categorias");
      };
      lista.appendChild(boton);
    });
  },

  categorias() {
    const c = document.getElementById("contenido");
    c.innerHTML = `
      <h1>¿Cuál es el motivo de tu consulta?</h1>
      <p class="subtitulo">Elige la opción que más se parece a tu caso.</p>
      <div class="opciones" id="lista-categorias"></div>
    `;
    const lista = document.getElementById("lista-categorias");
    opcionesActivas(estado.pais.categorias).filter(categoriaTieneCasosVisibles).forEach((cat) => {
      const boton = document.createElement("button");
      boton.className = "opcion";
      boton.innerHTML = `
        <span class="opcion-titulo">${cat.nombre}</span>
        <span class="opcion-detalle">${cat.resumen}</span>
      `;
      boton.onclick = () => {
        estado.categoria = cat;
        estado.caso = null;
        estado.etapa = null;
        estado.datosCaso = {};
        estado.grupoActual = 0;
        const casosVisibles = opcionesActivas(cat.casos);
        if (cat.casoDirecto && casosVisibles.length === 1) {
          estado.caso = casosVisibles[0];
          aplicarReglaServicio();
          if (cat.etapaDirecta) {
            estado.etapa = etapasDeCategoria(cat)[0];
            pantalla(pantallaTrasEtapaYCaso());
            return;
          }
          pantalla("etapa");
          return;
        }
        aplicarReglaServicio();
        pantalla(etapaVaPrimero() ? "etapa" : "casos");
      };
      lista.appendChild(boton);
    });
  },

  casos() {
    const c = document.getElementById("contenido");
    c.innerHTML = `
      <h1>¿Cuál es tu situación exacta?</h1>
      <p class="subtitulo">Así sabemos con qué consultor conectarte.</p>
      <div class="opciones" id="lista-casos"></div>
    `;
    const lista = document.getElementById("lista-casos");
    casosParaEtapaActual().forEach((caso) => {
      const boton = document.createElement("button");
      boton.className = "opcion";
      boton.innerHTML = `
        <span class="opcion-titulo">${caso.nombre}</span>
        <span class="opcion-detalle">${caso.resumen}</span>
      `;
      boton.onclick = () => {
        estado.caso = caso;
        if (etapaVaPrimero()) {
          // La etapa ya se eligió antes, con sus datos: no hay que borrarla.
          aplicarReglaServicio();
          pantalla(pantallaTrasEtapaYCaso());
        } else {
          estado.etapa = null;
          estado.datosCaso = {};
          estado.grupoActual = 0;
          aplicarReglaServicio();
          pantalla("etapa");
        }
      };
      lista.appendChild(boton);
    });
  },

  etapa() {
    const c = document.getElementById("contenido");
    c.innerHTML = `
      <h1>¿En qué punto está tu caso?</h1>
      <p class="subtitulo">Así tu asesor sabe desde dónde arrancar.</p>
      <div class="opciones" id="lista-etapas"></div>
    `;
    const lista = document.getElementById("lista-etapas");
    etapasDeCategoria(estado.categoria).filter(etapaTieneCasoDisponible).forEach((etapa) => {
      const boton = document.createElement("button");
      boton.className = "opcion";
      boton.innerHTML = `
        <span class="opcion-titulo">${escapeHtml(etapa.nombre)}</span>
        <span class="opcion-detalle">${escapeHtml(etapa.detalle)}</span>
      `;
      boton.onclick = () => {
        estado.etapa = etapa;
        estado.datosCaso = {};
        estado.grupoActual = 0;
        aplicarReglaServicio();
        if (etapaVaPrimero() && etapa.id === "iniciar-peticion") {
          estado.caso = casosParaEtapaActual()[0] || null;
          if (!estado.caso) {
            pantalla("etapa", false);
            return;
          }
          pantalla(pantallaTrasEtapaYCaso());
          return;
        }
        pantalla(etapaVaPrimero() ? "casos" : pantallaTrasEtapaYCaso());
      };
      lista.appendChild(boton);
    });
  },

  "caso-datos"() {
    const c = document.getElementById("contenido");
    const grupo = estado.etapa.grupos[estado.grupoActual];
    const ultimo = estado.grupoActual === estado.etapa.grupos.length - 1;

    c.innerHTML = `
      <h1>${escapeHtml(grupo.titulo)}</h1>
      <p class="subtitulo">${escapeHtml(estado.etapa.nombre)}</p>
      <div class="opciones" id="lista-campos" style="margin-bottom:20px;"></div>
      <p class="subtitulo" id="error-campos" role="alert" aria-live="polite" style="color:var(--acento-oscuro); display:none;"></p>
      <button class="boton-primario" id="btn-continuar">Continuar</button>
    `;

    const lista = document.getElementById("lista-campos");
    grupo.campos.forEach((campo) => lista.appendChild(dibujarCampo(campo)));

    document.getElementById("btn-continuar").onclick = () => {
      const error = document.getElementById("error-campos");
      for (const campo of grupo.campos) {
        const resultado = leerCampo(campo);
        if (!resultado.ok) {
          error.textContent = resultado.mensaje;
          error.style.display = "block";
          return;
        }
        estado.datosCaso[campo.id] = resultado.valor;
      }
      error.style.display = "none";
      if (ultimo) {
        pantalla("resumen");
      } else {
        estado.grupoActual += 1;
        pantalla("caso-datos");
      }
    };
  },

  resumen() {
    const c = document.getElementById("contenido");
    const precio = precioActual();
    const precioConocido = precio !== null && precio !== undefined;
    const mensajeServicio = mensajeServicioActual();
    const avisoPrevioPago = avisoPrevioPagoActual();
    c.innerHTML = `
      <h1>Así será tu proceso</h1>
      <p class="subtitulo">Revisa que todo esté correcto antes de agendar.</p>
      <div class="resumen-caja">
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Servicio</span>
          <span class="resumen-valor">${estado.servicio.nombre}</span>
        </div>
        <div class="resumen-fila">
          <span class="resumen-etiqueta">País</span>
          <span class="resumen-valor">${estado.pais.nombre}</span>
        </div>
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Motivo</span>
          <span class="resumen-valor">${estado.categoria.nombre}</span>
        </div>
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Tu caso</span>
          <span class="resumen-valor">${estado.caso.nombre}</span>
        </div>
        <div class="resumen-fila">
          <span class="resumen-etiqueta">En qué punto vas</span>
          <span class="resumen-valor">${escapeHtml(estado.etapa.nombre)}</span>
        </div>
        ${filasDatosCaso()}
        ${MODO_SOLICITUD_WEB ? `
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Duración</span>
          <span class="resumen-valor">${duracionActual() === 30 ? "30 minutos" : "1 hora"}, por videollamada</span>
        </div>` : ""}
        ${MODO_AGENDA_WHATSAPP || MODO_SOLICITUD_WEB ? "" : `
        <div class="precio-grande">
          <div class="precio-numero">${precioConocido ? formatearPrecio(precio) : "Por confirmar"}</div>
          <div class="precio-nota">${precioConocido
            ? `Precio de ${estado.servicio.nombre}`
            : "Un asesor te confirmará el precio exacto"}</div>
        </div>`}
      </div>
      ${mensajeServicio ? `<p class="aviso-precio">${escapeHtml(mensajeServicio)}</p>` : ""}
      ${avisoPrevioPago ? `<p class="aviso-precio">${escapeHtml(avisoPrevioPago)}</p>` : ""}
      <p class="subtitulo" style="margin-bottom:8px; font-weight:600; color:var(--ink);">Estos son los pasos:</p>
      <ol class="pasos-lista">
        ${(MODO_AGENDA_WHATSAPP ? PASOS_POR_WHATSAPP : MODO_SOLICITUD_WEB ? PASOS_SOLICITUD_WEB : estado.servicio.pasos).map((p) => `<li>${p}</li>`).join("")}
      </ol>
      <button class="boton-primario" id="btn-continuar">${MODO_AGENDA_WHATSAPP ? "Agendar por WhatsApp" : MODO_SOLICITUD_WEB ? "Elegir día y hora" : "Continuar con mi cita"}</button>
      ${MODO_AGENDA_WHATSAPP ? `<p class="subtitulo" style="margin-top:12px;">Se abrirá WhatsApp con tu caso ya escrito. Solo tienes que enviarlo.</p>` : ""}
      ${MODO_SOLICITUD_WEB ? `<button class="boton-secundario" id="btn-por-whatsapp" style="margin-top:10px;">Prefiero coordinar por WhatsApp</button>` : ""}
      ${MODO_SOLICITUD_WEB && estado.servicio.id !== "proceso" ? `<p class="subtitulo" style="margin-top:14px;">Si después haces el proceso completo con nosotros, lo que pagues por esta consulta se te descuenta del total.</p>` : ""}
    `;
    const porWhatsapp = document.getElementById("btn-por-whatsapp");
    if (porWhatsapp) porWhatsapp.onclick = agendarPorWhatsapp;
    document.getElementById("btn-continuar").onclick = MODO_AGENDA_WHATSAPP
      ? agendarPorWhatsapp
      : () => pantalla("fecha");
  },

  async fecha() {
    const c = document.getElementById("contenido");

    if (!SUPABASE_CONFIGURADO) {
      c.innerHTML = `
        <h1>Falta conectar los horarios</h1>
        <p class="subtitulo">Esta parte todavía no tiene el proyecto de Supabase configurado en <code>config.js</code>. Avísale a Gedalías.</p>
      `;
      return;
    }

    c.innerHTML = `
      <h1>¿Qué día te queda bien?</h1>
      <p class="subtitulo">${MODO_SOLICITUD_WEB
        ? `Tu consulta dura ${duracionActual() === 30 ? "30 minutos" : "1 hora"}. Estos son los horarios libres, en hora de República Dominicana.`
        : "Estos son los horarios libres para tu consulta con un asesor. Todos están en hora de Santo Domingo (UTC-4)."}</p>
      <div id="lista-fechas"><p class="subtitulo">Buscando horarios disponibles…</p></div>
    `;

    const lista = document.getElementById("lista-fechas");
    try {
      const disponibilidad = MODO_SOLICITUD_WEB
        ? await obtenerHorariosWeb(duracionActual())
        : await obtenerDisponibilidad();
      if (MODO_SOLICITUD_WEB && !disponibilidad.ok) throw new Error(disponibilidad.error || "sin_horarios");
      const todos = disponibilidad.dias || [];
      // Si el cliente ya tiene fecha en el consulado, prepararlo DESPUÉS no
      // sirve de nada: esos días ni se le enseñan, para que no pague por algo
      // que llega tarde.
      const tope = estado.datosCaso?.fecha_cita ?? null;
      // Estrictamente ANTES, no el mismo día: solo guardamos la fecha de la
      // cita en el consulado, no la hora, así que una consulta ese mismo día
      // podría caer después de la entrevista y llegar tarde igual.
      const dias = tope ? todos.filter((d) => d.fecha < tope) : todos;

      if (todos.length === 0) {
        lista.innerHTML = `<p class="subtitulo">No hay horarios libres por ahora. Escríbenos y te avisamos apenas se abra un espacio.</p>`;
        ayudaHorarios(lista);
        return;
      }
      if (dias.length === 0) {
        // Sin "el" delante: nombreDelDia puede devolver "Hoy" o "Mañana", y
        // "es el Mañana" queda mal escrito.
        lista.innerHTML = `<p class="subtitulo">Tu cita en el consulado es ${nombreDelDia(tope).replace(/^./, (letra) => letra.toLowerCase())} y no nos queda ningún horario libre antes de esa fecha. Escríbenos: buscamos cómo atenderte a tiempo.</p>`;
        ayudaHorarios(lista);
        return;
      }
      lista.innerHTML = "";
      dias.forEach((dia) => {
        const bloque = document.createElement("div");
        bloque.className = "resumen-caja";
        bloque.style.marginBottom = "12px";
        bloque.innerHTML = `
          <div class="admin-categoria-titulo" style="margin-bottom:10px;">${nombreDelDia(dia.fecha)}</div>
          <div class="opciones" style="flex-direction:row; flex-wrap:wrap; gap:8px;"></div>
        `;
        const contenedorHoras = bloque.querySelector(".opciones");
        dia.horas.forEach((hora) => {
          const boton = document.createElement("button");
          boton.className = "opcion";
          boton.style.padding = "10px 14px";
          boton.setAttribute("aria-label", `${formatearHora12(hora)}, ${formatearFechaCompleta(dia.fecha)}`);
          boton.innerHTML = `<span class="opcion-titulo">${formatearHora12(hora)}</span>`;
          boton.onclick = () => {
            estado.fecha = dia.fecha;
            estado.hora = hora;
            pantalla("datos");
          };
          contenedorHoras.appendChild(boton);
        });
        lista.appendChild(bloque);
      });
    } catch (e) {
      console.error(e);
      lista.innerHTML = `
        <p class="subtitulo">No pudimos cargar los horarios. Revisa tu conexión e intenta de nuevo.</p>
        <button class="boton-secundario" id="btn-reintentar-horarios">Volver a intentar</button>
      `;
      lista.querySelector("#btn-reintentar-horarios").onclick = () => render.fecha();
      ayudaHorarios(lista);
    }
  },

  datos() {
    const c = document.getElementById("contenido");
    if (MODO_SOLICITUD_WEB) return pantallaSolicitar(c);
    c.innerHTML = `
      <h1>¿A nombre de quién es la cita?</h1>
      <p class="subtitulo">${MODO_DEMO_PUBLICA
        ? "Esta es una demostración: los datos no se enviarán ni se guardarán."
        : "Aquí te llegará la confirmación y todos los avisos."}</p>
      <div class="opciones" style="margin-bottom:20px;">
        <label class="campo-etiqueta" for="input-nombre">Nombre completo</label>
        <input id="input-nombre" type="text" placeholder="Escribe tu nombre" autocomplete="name" aria-describedby="error-datos"
          style="padding:16px 18px; border:1.5px solid var(--gris-claro); border-radius:var(--radio); font-size:16px; font-family:inherit;" />
        <label class="campo-etiqueta" for="input-email">Correo electrónico</label>
        <input id="input-email" type="email" placeholder="nombre@correo.com" autocomplete="email" inputmode="email" aria-describedby="error-datos"
          style="padding:16px 18px; border:1.5px solid var(--gris-claro); border-radius:var(--radio); font-size:16px; font-family:inherit;" />
      </div>
      <p class="subtitulo" id="error-datos" role="alert" aria-live="polite" style="color:var(--acento-oscuro); display:none;"></p>
      <button class="boton-primario" id="btn-continuar">Continuar</button>
    `;
    // Los valores se asignan por propiedad (no por HTML) porque el nombre
    // puede venir de la URL (?nombre=) y no debe interpretarse como markup.
    document.getElementById("input-nombre").value = estado.nombre ?? "";
    document.getElementById("input-email").value = estado.email ?? "";
    document.getElementById("btn-continuar").onclick = () => {
      const nombre = document.getElementById("input-nombre").value.trim();
      const email = document.getElementById("input-email").value.trim();
      const error = document.getElementById("error-datos");
      const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      if (!nombre || !correoValido) {
        error.textContent = !nombre ? "Escribe tu nombre completo." : "Escribe un correo válido.";
        error.style.display = "block";
        document.getElementById(!nombre ? "input-nombre" : "input-email").focus();
        return;
      }
      estado.nombre = nombre;
      estado.email = email;
      pantalla("pago");
    };
  },

  pago() {
    const c = document.getElementById("contenido");
    const precio = precioActual();
    const precioConocido = precio !== null && precio !== undefined;
    const mensajeServicio = mensajeServicioActual();
    const avisoPrevioPago = avisoPrevioPagoActual();
    c.innerHTML = `
      <h1>${MODO_DEMO_PUBLICA ? "Revisa tu cita de prueba" : `Confirma y paga tu ${estado.servicio.nombreCorto}`}</h1>
      <div class="resumen-caja">
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Servicio</span>
          <span class="resumen-valor">${estado.servicio.nombre}</span>
        </div>
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Cita</span>
          <span class="resumen-valor">${formatearFechaCompleta(estado.fecha)} · ${formatearHora12(estado.hora)}</span>
        </div>
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Horario</span>
          <span class="resumen-valor">Santo Domingo (UTC-4)</span>
        </div>
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Trámite</span>
          <span class="resumen-valor">${escapeHtml(estado.caso.nombre)}</span>
        </div>
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Etapa</span>
          <span class="resumen-valor">${escapeHtml(estado.etapa.nombre)}</span>
        </div>
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Nombre</span>
          <span class="resumen-valor">${escapeHtml(estado.nombre)}</span>
        </div>
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Correo</span>
          <span class="resumen-valor">${escapeHtml(estado.email)}</span>
        </div>
        <div class="precio-grande">
          <div class="precio-numero">${precioConocido ? formatearPrecio(precio) : "Por confirmar"}</div>
          <div class="precio-nota">${MODO_DEMO_PUBLICA
            ? "Simulación para conocer cómo funcionará el proceso"
            : "Si no confirmamos tu cita en 24 horas, te devolvemos el 100%"}</div>
        </div>
      </div>
      ${mensajeServicio ? `<p class="aviso-precio">${escapeHtml(mensajeServicio)}</p>` : ""}
      ${avisoPrevioPago ? `<p class="aviso-precio">${escapeHtml(avisoPrevioPago)}</p>` : ""}
      <p class="aviso-precio">${MODO_DEMO_PUBLICA
        ? "Demo pública: no se cobra, no se crea una cita y no se envían datos"
        : "Pago de prueba — todavía no se cobra dinero real"}</p>
      <p class="subtitulo" id="error-pago" role="alert" aria-live="polite" style="color:var(--acento-oscuro); display:none; margin-top:16px;"></p>
      <button class="boton-primario" id="btn-pagar" style="margin-top:20px;">${MODO_DEMO_PUBLICA
        ? "Completar demostración"
        : "Pagar y confirmar mi cita"}</button>
    `;
    document.getElementById("btn-pagar").onclick = async () => {
      const boton = document.getElementById("btn-pagar");
      const error = document.getElementById("error-pago");
      error.style.display = "none";
      boton.disabled = true;
      boton.textContent = "Procesando…";
      try {
        const resultado = await crearCita({
          nombre: estado.nombre,
          email: estado.email,
          paisId: estado.pais.id,
          paisNombre: estado.pais.nombre,
          categoriaId: estado.categoria.id,
          categoriaNombre: estado.categoria.nombre,
          casoId: estado.caso.id,
          casoNombre: estado.caso.nombre,
          precio: precio,
          fecha: estado.fecha,
          hora: estado.hora + ":00",
          perfil: estado.perfilQuiz,
          tipoServicio: estado.servicio.id,
          etapa: estado.etapa.id,
          datosCaso: estado.datosCaso,
        });
        if (resultado.error === "horario_ocupado") {
          error.textContent = "Justo se ocupó ese horario. Elige otro, por favor.";
          error.style.display = "block";
          boton.disabled = false;
          boton.textContent = "Pagar y confirmar mi cita";
          return;
        }
        if (!resultado.ok) {
          throw new Error(resultado.error || "error_desconocido");
        }
        estado.token = resultado.token;
        estado.correoEnviado = MODO_DEMO_PUBLICA ? null : await notificarCita(resultado.token);
        if (!MODO_DEMO_PUBLICA && !estado.correoEnviado) {
          // Un solo reintento — la cita ya está paga y guardada, esto solo
          // es para no dejar al cliente sin su correo por un fallo pasajero.
          estado.correoEnviado = await notificarCita(resultado.token);
        }
        pantalla("confirmacion");
      } catch (e) {
        console.error(e);
        error.textContent = "No pudimos procesar tu pago. Intenta de nuevo.";
        error.style.display = "block";
        boton.disabled = false;
        boton.textContent = "Pagar y confirmar mi cita";
      }
    };
  },

  confirmacion() {
    const c = document.getElementById("contenido");
    if (MODO_DEMO_PUBLICA) {
      c.innerHTML = `
        <h1>¡Demostración completada, ${escapeHtml(estado.nombre)}!</h1>
        <p class="subtitulo">Recorriste el flujo completo de <strong>${escapeHtml(estado.servicio.nombre)}</strong> para <strong>${escapeHtml(estado.caso.nombre)}</strong>.</p>
        <div class="resumen-caja">
          <div class="resumen-fila">
            <span class="resumen-etiqueta">Modo de demostración</span>
            <span class="resumen-valor">Sin cita ni pago real</span>
          </div>
        </div>
        <p class="aviso-precio">No guardamos tus datos ni enviamos correos. Cuando activemos el servicio, aquí recibirás la confirmación y los próximos pasos.</p>
        <a class="boton-primario" href="index.html">Volver al inicio</a>
      `;
      return;
    }
    c.innerHTML = `
      <h1>¡Listo, ${escapeHtml(estado.nombre)}!</h1>
      <p class="subtitulo">Tu consulta para <strong>${escapeHtml(estado.caso.nombre)}</strong> el ${formatearFechaCompleta(estado.fecha)} a las ${formatearHora12(estado.hora)}, hora de Santo Domingo (UTC-4), quedó registrada.</p>
      <div class="resumen-caja">
        <div class="resumen-fila">
          <span class="resumen-etiqueta">Qué sigue ahora</span>
        </div>
      </div>
      <ol class="pasos-lista">
        <li>Un consultor va a confirmar tu cita muy pronto</li>
        <li>Te llegará un correo a <strong>${escapeHtml(estado.email)}</strong> con el link para llenar tu formulario</li>
        <li>Ese mismo correo tendrá el acceso a tu reunión virtual</li>
      </ol>
      <p class="subtitulo">Si no te confirmamos en 24 horas, te devolvemos el 100% de tu pago.</p>
      ${estado.correoEnviado === false ? `<p class="aviso-precio">No pudimos confirmar el envío del correo. Tu cita quedó guardada igual — si no te llega en unos minutos, escríbenos.</p>` : ""}
    `;
  }
};

// Último paso de la reserva en la web: nombre y WhatsApp. Al enviar, el
// horario queda apartado y la persona pasa a la página de su cita, donde
// están el monto, las cuentas y el botón para mandar el comprobante.
const ERRORES_SOLICITUD = {
  horario_ocupado: "Justo se ocupó ese horario. Vuelve atrás y elige otro, por favor.",
  muy_pronto: "Ese horario ya está muy cerca. Vuelve atrás y elige otro, por favor.",
  fecha_pasada: "Ese horario ya pasó. Vuelve atrás y elige otro, por favor.",
  telefono_invalido: "Revisa tu número de WhatsApp: debe tener al menos 10 dígitos.",
  falta_nombre: "Escribe tu nombre completo.",
  demasiadas_solicitudes: "Ya tienes dos solicitudes esperando confirmación. Escríbenos por WhatsApp y te ayudamos.",
  intenta_mas_tarde: "Tenemos muchas solicitudes en este momento. Escríbenos por WhatsApp y te atendemos.",
  solo_consulta: "Este trámite comienza con una consulta. Vuelve al inicio y elige la Orientación, por favor.",
};

function ayudaHorarios(lista) {
  const enlace = document.createElement("a");
  enlace.className = "boton-secundario";
  enlace.href = `https://wa.me/${WHATSAPP_NEGOCIO}?text=${encodeURIComponent("Hola, necesito ayuda para encontrar un horario de consulta.")}`;
  enlace.target = "_blank";
  enlace.rel = "noopener noreferrer";
  enlace.textContent = "Consultar horarios por WhatsApp";
  lista.appendChild(enlace);
}

function pantallaSolicitar(c) {
  const estiloCampo = "padding:16px 18px; border:1.5px solid var(--gris-claro); border-radius:var(--radio); font-size:16px; font-family:inherit;";
  c.innerHTML = `
    <h1>¿A nombre de quién es la cita?</h1>
    <p class="subtitulo">${formatearFechaCompleta(estado.fecha)} a las ${formatearHora12(estado.hora)}, hora de República Dominicana.</p>
    <p class="subtitulo">Usaremos estos datos para gestionar tu cita y contactarte por WhatsApp o correo.</p>
    <div class="opciones" style="margin-bottom:20px;">
      <label class="campo-etiqueta" for="input-nombre">Nombre completo</label>
      <input id="input-nombre" type="text" placeholder="Escribe tu nombre" autocomplete="name" aria-describedby="error-datos" style="${estiloCampo}" />
      <label class="campo-etiqueta" for="input-telefono">Tu WhatsApp</label>
      <input id="input-telefono" type="tel" placeholder="809 000 0000" autocomplete="tel" inputmode="tel" aria-describedby="error-datos" style="${estiloCampo}" />
      <label class="campo-etiqueta" for="input-correo">Tu correo</label>
      <input id="input-correo" type="email" placeholder="nombre@correo.com" autocomplete="email" inputmode="email" aria-describedby="error-datos" style="${estiloCampo}" />
      <p class="subtitulo" style="margin:-4px 0 0; font-size:14px;">Ahí te llega tu recibo cuando confirmemos el pago.</p>
    </div>
    <p class="subtitulo" id="error-datos" role="alert" aria-live="polite" style="color:var(--acento-oscuro); display:none;"></p>
    <button class="boton-primario" id="btn-continuar">Apartar mi horario</button>
    <p class="subtitulo" style="margin-top:12px;">Te lo guardamos mientras haces la transferencia. Tu cita queda confirmada cuando verifiquemos el pago.</p>
  `;
  document.getElementById("input-nombre").value = estado.nombre ?? "";
  document.getElementById("input-telefono").value = estado.telefono ?? "";
  document.getElementById("input-correo").value = estado.correo ?? "";

  const boton = document.getElementById("btn-continuar");
  const error = document.getElementById("error-datos");
  const avisar = (texto, campo) => {
    error.textContent = texto;
    error.style.display = "block";
    if (campo) document.getElementById(campo).focus();
  };

  boton.onclick = async () => {
    const nombre = document.getElementById("input-nombre").value.trim();
    const telefono = document.getElementById("input-telefono").value.trim();
    error.style.display = "none";
    if (nombre.length < 2) return avisar(ERRORES_SOLICITUD.falta_nombre, "input-nombre");
    if (telefono.replace(/\D/g, "").length < 10) return avisar(ERRORES_SOLICITUD.telefono_invalido, "input-telefono");
    const correo = document.getElementById("input-correo").value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return avisar("Revisa tu correo: ahí te llega el recibo.", "input-correo");
    estado.nombre = nombre;
    estado.telefono = telefono;
    estado.correo = correo;

    boton.disabled = true;
    boton.textContent = "Apartando tu horario…";
    try {
      const resultado = await solicitarCitaWeb({
        nombre,
        telefono,
        email: correo,
        paisId: estado.pais.id,
        paisNombre: estado.pais.nombre,
        categoriaId: estado.categoria.id,
        categoriaNombre: estado.categoria.nombre,
        casoId: estado.caso.id,
        casoNombre: estado.caso.nombre,
        fecha: estado.fecha,
        hora: estado.hora,
        tipoServicio: estado.servicio.id,
        etapa: estado.etapa.id,
        datosCaso: estado.datosCaso,
        perfil: estado.perfilQuiz,
      });
      if (resultado.ok) {
        await avisarSolicitudAlEquipo(resultado.token);
        window.location.href = `mi-cita.html?token=${encodeURIComponent(resultado.token)}`;
        return;
      }
      avisar(ERRORES_SOLICITUD[resultado.error] || "No pudimos apartar tu horario. Inténtalo de nuevo o escríbenos por WhatsApp.");
    } catch (e) {
      console.error(e);
      avisar("No pudimos apartar tu horario. Revisa tu conexión e inténtalo de nuevo.");
    }
    boton.disabled = false;
    boton.textContent = "Apartar mi horario";
  };
}

function formatearFechaCompleta(fechaISO) {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  return new Intl.DateTimeFormat("es-DO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date(anio, mes - 1, dia));
}

function prepararEntradaDesdeEvaluacion() {
  if (parametrosEntrada.get("origen") !== "evaluacion") return null;
  const pais = estado.catalogo.find((item) => item.id === parametrosEntrada.get("pais"));
  const categoria = pais?.categorias.find((item) => item.id === parametrosEntrada.get("categoria"));
  const caso = categoria?.casos.find((item) => item.id === parametrosEntrada.get("caso"));
  if (!pais || !categoria || !caso || caso.visible === false || !estado.servicio) return null;
  estado.pais = pais;
  estado.categoria = categoria;
  estado.caso = caso;
  aplicarReglaServicio();
  return "etapa";
}

// Un trámite sin precio de proceso completo en la lista de las asesoras solo
// ofrece consulta. Se marca igual que los que ya traían esa regla de fábrica,
// así el resto del recorrido no tiene que saber de dónde vino.
async function marcarTramitesSoloConsulta() {
  let respuesta = null;
  try {
    respuesta = await Promise.race([
      obtenerServiciosWeb(),
      new Promise((listo) => setTimeout(() => listo(null), 3000)),
    ]);
  } catch (e) {
    console.warn("No se pudo consultar qué trámites tienen proceso:", e);
  }
  // Sin respuesta se sigue como antes: el servidor rechaza lo que no aplique.
  if (!respuesta?.ok || !Array.isArray(respuesta.con_proceso)) return;
  const conProceso = new Set(respuesta.con_proceso);
  estado.catalogo.forEach((pais) => pais.categorias.forEach((categoria) => categoria.casos.forEach((caso) => {
    if (conProceso.has(`${pais.id}:${caso.id}`)) return;
    if (caso.servicioObligatorio || categoria.servicioObligatorio) return;
    caso.servicioObligatorio = "orientacion";
    caso.mensajeServicio = "Este trámite comienza con una consulta. En esa cita revisamos tu caso y te decimos cómo seguir.";
  })));
}

async function iniciarRecorrido() {
  if (MODO_SOLICITUD_WEB) {
    document.getElementById("pantalla").innerHTML = `<div class="contenido"><p class="subtitulo">Cargando…</p></div>`;
    await marcarTramitesSoloConsulta();
  }
  pantalla(prepararEntradaDesdeEvaluacion() || (PREGUNTA_SERVICIO ? "servicio" : "paises"));
}

iniciarRecorrido();
