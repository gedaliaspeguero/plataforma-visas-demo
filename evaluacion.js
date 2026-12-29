// Evaluación local. Compartir el perfil requiere autorización expresa.
const TEXTOS = {
  WHATSAPP_NUMBER: typeof WHATSAPP_NEGOCIO !== "undefined" ? WHATSAPP_NEGOCIO : "18098620377",
  BRAND_NAME: "Tu Viaje Legal 360",

  INTRO: {
    eyebrow: "Visa B1/B2 para Estados Unidos — gratis",
    headline: "Descubre qué conviene revisar antes de solicitar tu visa.",
    stat: "Esta evaluación organiza la información inicial de tu perfil. La decisión final siempre corresponde al consulado.",
    sub: "Preguntas que se adaptan a tus respuestas para identificar qué información tienes clara y qué conviene revisar con un asesor. Sin compromiso.",
    ctaStart: "Evaluar mi perfil gratis — 2 minutos",
  },

  NAME_CAPTURE: {
    headline: "¿Cómo te llamas?",
    sub: "Puedes usar un apodo o dejarlo en blanco.",
    aviso: "Tu nombre le llega a nuestro equipo junto con tu resultado.",
    placeholder: "Tu nombre",
    ctaContinue: "Continuar",
    ctaSkip: "Saltar este paso",
  },

  RESULT: {
    pillarTierNote: {
      fuerte: "La información que diste en esta área está bastante clara.",
      medio: "Hay información de esta área que conviene revisar.",
      riesgo: "Esta área merece una revisión cuidadosa antes de avanzar.",
    },
    bandLabels: {
      fuerte: "Tienes una buena base para orientarte",
      medio: "Hay varios puntos que conviene aclarar",
      riesgo: "Conviene revisar tu situación antes de avanzar",
    },
    bandTaglines: {
      fuerte: "Tus respuestas permiten identificar un punto de partida. Un asesor puede confirmar qué aplica realmente a tu caso.",
      medio: "Tus respuestas dejan algunas áreas abiertas. Revisarlas antes de solicitar puede ayudarte a tomar mejores decisiones.",
      riesgo: "Tus respuestas necesitan contexto profesional antes de decidir el siguiente paso o pagar tasas oficiales.",
    },
    nextStep: "Es una orientación, no predice la decisión del consulado. Un asesor puede revisar contigo estas áreas.",
    ctaAgendar: "Agendar mi consulta con un experto",
    ctaWhatsapp: "Hablar con un asesor por WhatsApp",
    ctaShare: "Compartir este test",
    shareText: "Hice el test de Tu Viaje Legal 360 para evaluar mi perfil de visa. Pruébalo:",
    whatsappIntro: "Hola. Hice la evaluación B1/B2 y quiero hablar con un asesor.",
  },

  FOOTER_DISCLAIMER:
    "Esta evaluación es orientativa y educativa. No constituye asesoría legal ni migratoria, y no predice ni garantiza la decisión consular.",
};

const state = {
  step: "intro", // intro | question | name | result
  questionIndex: 0,
  answers: {},
  userName: "",
  caseNumber: null,
  flow: [...QUESTIONS],
};

let isTransitioning = false;

function ensureCaseNumber() {
  if (!state.caseNumber) {
    state.caseNumber = String(Math.floor(100000 + Math.random() * 900000));
  }
}

const stage = document.getElementById("screenStage");
const progressHeader = document.getElementById("progressHeader");
const progressTrack = document.getElementById("progressTrack");
const progressFill = document.getElementById("progressFill");
const backBtn = document.getElementById("backBtn");

document.getElementById("footerDisclaimer").textContent = TEXTOS.FOOTER_DISCLAIMER;

// ---------- El cielo y el avioncito (la parte divertida) ----------

const MENOS_MOVIMIENTO = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const COLORES_FIESTA = ["#7ef0ff", "#a78bff", "#ff8fd2", "#8affc8", "#ffd166", "#ff5a5f"];
const progresoAvion = document.getElementById("progresoAvion");
progresoAvion.innerHTML = Avioncito.svg({ halo: false });

function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Estrellas y nubes repartidas al azar: cada visita el cielo es distinto.
(function pintarCielo() {
  const cielo = document.getElementById("estrellas");
  if (!cielo) return;
  let html = "";
  for (let i = 0; i < 28; i++) {
    const tam = (1.5 + Math.random() * 2.5).toFixed(1);
    html += `<span class="estrella" style="left:${(Math.random() * 100).toFixed(2)}%;top:${(Math.random() * 100).toFixed(2)}%;width:${tam}px;height:${tam}px;animation-delay:${(Math.random() * 3).toFixed(2)}s;animation-duration:${(2.2 + Math.random() * 2.6).toFixed(2)}s"></span>`;
  }
  for (let i = 0; i < 3; i++) {
    html += `<span class="nube" style="top:${12 + i * 28}%;width:${110 + i * 40}px;animation-duration:${38 + i * 14}s;animation-delay:-${i * 15}s"></span>`;
  }
  cielo.innerHTML = html;
})();

// El avioncito que acompaña: entra volando, flota y dice algo.
function guia(texto, expresion = "feliz", grande = false) {
  return `
    <div class="guia${grande ? " guia-grande" : ""}">
      <div class="guia-avion av-entrando"><div class="av-flotando">${Avioncito.conEstela({ expresion })}</div></div>
      ${texto ? `<p class="globo">${texto}</p>` : ""}
    </div>`;
}

// Chispitas de colores donde la persona tocó.
function chispas(x, y, cantidad = 12) {
  if (MENOS_MOVIMIENTO) return;
  for (let i = 0; i < cantidad; i++) {
    const c = document.createElement("span");
    const angulo = (Math.PI * 2 * i) / cantidad + Math.random() * 0.5;
    const distancia = 40 + Math.random() * 50;
    c.className = "chispa";
    c.style.left = `${x - 4}px`;
    c.style.top = `${y - 4}px`;
    c.style.background = COLORES_FIESTA[i % COLORES_FIESTA.length];
    c.style.setProperty("--dx", `${Math.cos(angulo) * distancia}px`);
    c.style.setProperty("--dy", `${Math.sin(angulo) * distancia}px`);
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 700);
  }
}

// Confeti al llegar al resultado (más mientras mejor salió).
function confeti(cantidad) {
  if (MENOS_MOVIMIENTO) return;
  for (let i = 0; i < cantidad; i++) {
    const c = document.createElement("span");
    const dura = 2.2 + Math.random() * 1.8;
    c.className = "confeti";
    c.style.left = `${Math.random() * 100}vw`;
    c.style.background = COLORES_FIESTA[i % COLORES_FIESTA.length];
    c.style.animationDuration = `${dura}s`;
    c.style.animationDelay = `${Math.random() * 0.6}s`;
    c.style.setProperty("--dx", `${(Math.random() - 0.5) * 160}px`);
    c.style.setProperty("--giro", `${360 + Math.random() * 720}deg`);
    document.body.appendChild(c);
    setTimeout(() => c.remove(), (dura + 0.8) * 1000);
  }
}

backBtn.addEventListener("click", goBack);

function goBack() {
  if (state.step === "question") {
    if (state.questionIndex === 0) {
      transitionTo(() => { state.step = "intro"; });
    } else {
      transitionTo(() => { state.questionIndex -= 1; });
    }
  } else if (state.step === "name") {
    transitionTo(() => {
      state.step = "question";
      state.questionIndex = state.flow.length - 1;
    });
  }
}

function transitionTo(mutate) {
  if (isTransitioning) return;
  const current = stage.querySelector(".screen");
  if (current) {
    isTransitioning = true;
    current.classList.add("exiting");
    setTimeout(() => {
      mutate();
      render();
      isTransitioning = false;
    }, 150);
  } else {
    mutate();
    render();
  }
}

function render() {
  stage.innerHTML = "";
  updateProgressHeader();

  if (state.step === "intro") stage.appendChild(renderIntro());
  else if (state.step === "question") stage.appendChild(renderQuestion());
  else if (state.step === "name") stage.appendChild(renderNameCapture());
  else if (state.step === "revisando") stage.appendChild(renderRevisando());
  else if (state.step === "result") stage.appendChild(renderResult());

  window.scrollTo(0, 0);
  requestAnimationFrame(() => {
    const titulo = stage.querySelector("h1, h2");
    if (titulo) {
      titulo.tabIndex = -1;
      titulo.focus({ preventScroll: true });
    }
  });
}

function moverAvionDelProgreso(pct) {
  const antes = progresoAvion.style.left;
  progresoAvion.style.left = `${pct}%`;
  if (antes && antes !== progresoAvion.style.left) {
    progresoAvion.classList.remove("saltando");
    void progresoAvion.offsetWidth;
    progresoAvion.classList.add("saltando");
  }
}

function updateProgressHeader() {
  if (state.step === "question") {
    progressHeader.hidden = false;
    const pct = ((state.questionIndex + 1) / (state.flow.length + 1)) * 100;
    progressFill.style.width = `${pct}%`;
    moverAvionDelProgreso(pct);
    progressTrack.setAttribute("aria-valuenow", String(state.questionIndex + 1));
    progressTrack.setAttribute("aria-valuemax", String(state.flow.length + 1));
    backBtn.style.visibility = "visible";
  } else if (state.step === "name") {
    progressHeader.hidden = false;
    progressFill.style.width = "100%";
    moverAvionDelProgreso(100);
    progressTrack.setAttribute("aria-valuenow", String(state.flow.length + 1));
    progressTrack.setAttribute("aria-valuemax", String(state.flow.length + 1));
    backBtn.style.visibility = "visible";
  } else {
    progressHeader.hidden = true;
  }
}

// ---------- Intro ----------
function renderIntro() {
  const el = document.createElement("div");
  el.className = "screen";
  const t = TEXTOS.INTRO;
  el.innerHTML = `
    ${guia("¡Hola! Soy tu copiloto. Son 2 minutitos y despegamos.", "feliz", true)}
    <p class="intro-eyebrow">${t.eyebrow}</p>
    <h1 class="intro-headline">${t.headline}</h1>
    <div class="intro-stat-card">${t.stat}</div>
    <p class="intro-sub">${t.sub}</p>
    <p class="intro-sub">Al terminar, nuestro equipo recibe tu resultado y tus respuestas. Se borran a los 30 días.</p>
    <button class="btn-primary btn-estrella" id="startBtn">${t.ctaStart}</button>
  `;
  el.querySelector("#startBtn").addEventListener("click", () => {
    transitionTo(() => {
      state.step = "question";
      state.questionIndex = 0;
      state.answers = {};
      state.flow = [...QUESTIONS];
    });
  });
  return el;
}

// ---------- Pregunta ----------
function renderQuestion() {
  const q = state.flow[state.questionIndex];
  const el = document.createElement("div");
  el.className = "screen";

  const pillarLabel = PILLARS[q.pillar].label;
  const currentAnswer = state.answers[q.id];

  el.innerHTML = `
    <p class="question-pillar">Pregunta ${state.questionIndex + 1} de ${state.flow.length} · ${pillarLabel}</p>
    <h2 class="question-text">${q.text}</h2>
    ${q.type === "multi" ? '<p class="multi-hint">Puedes elegir varias opciones</p>' : ""}
    <div class="options-list" id="optionsList"></div>
    ${q.type === "multi" ? '<button class="btn-primary continue-btn" id="continueBtn">Continuar</button>' : ""}
  `;

  const list = el.querySelector("#optionsList");
  q.options.forEach((opt) => {
    const card = document.createElement("button");
    card.className = "option-card";
    card.type = "button";
    const isSelected =
      q.type === "multi"
        ? Array.isArray(currentAnswer) && currentAnswer.includes(opt.value)
        : currentAnswer === opt.value;
    if (isSelected) card.classList.add("selected");
    card.setAttribute("aria-label", opt.label);
    if (q.type === "multi") card.setAttribute("aria-pressed", isSelected ? "true" : "false");
    card.innerHTML = `<span>${opt.label}</span><span class="option-check">✓</span>`;

    card.addEventListener("click", (evento) => {
      if (isTransitioning) return;
      const caja = card.getBoundingClientRect();
      chispas(evento.clientX || caja.left + caja.width / 2, evento.clientY || caja.top + caja.height / 2);
      if (q.type === "multi") {
        handleMultiSelect(q, opt, card, list);
      } else {
        state.answers[q.id] = opt.value;
        syncFollowUpsFor(q);
        goToNextQuestion();
      }
    });

    list.appendChild(card);
  });

  if (q.type === "multi") {
    el.querySelector("#continueBtn").addEventListener("click", () => handleMultiContinue(q, list));
  }

  return el;
}

function handleMultiSelect(question, opt, cardEl, listEl) {
  const current = Array.isArray(state.answers[question.id]) ? [...state.answers[question.id]] : [];

  if (opt.exclusive) {
    state.answers[question.id] = current.includes(opt.value) ? [] : [opt.value];
  } else {
    const withoutExclusive = current.filter((v) => {
      const o = question.options.find((o) => o.value === v);
      return !(o && o.exclusive);
    });
    const idx = withoutExclusive.indexOf(opt.value);
    if (idx >= 0) withoutExclusive.splice(idx, 1);
    else withoutExclusive.push(opt.value);
    state.answers[question.id] = withoutExclusive;
  }

  const selected = state.answers[question.id];
  Array.from(listEl.children).forEach((child, i) => {
    const isSel = selected.includes(question.options[i].value);
    child.classList.toggle("selected", isSel);
    child.setAttribute("aria-pressed", isSel ? "true" : "false");
  });
}

function handleMultiContinue(question, listEl) {
  const answer = state.answers[question.id];
  if (!Array.isArray(answer) || answer.length === 0) {
    listEl.classList.add("shake");
    setTimeout(() => listEl.classList.remove("shake"), 320);
    return;
  }
  syncFollowUpsFor(question);
  goToNextQuestion();
}

function syncFollowUpsFor(question) {
  const rule = FOLLOW_UPS.find((f) => f.afterQuestionId === question.id);
  if (!rule) return;

  const existingIdx = state.flow.findIndex((q) => q.id === rule.question.id);
  const answer = state.answers[question.id];
  const matches = Array.isArray(answer) ? answer.some(rule.trigger) : rule.trigger(answer);
  if (!matches && existingIdx !== -1) {
    state.flow.splice(existingIdx, 1);
    delete state.answers[rule.question.id];
  } else if (matches && existingIdx === -1) {
    const parentIdx = state.flow.findIndex((q) => q.id === question.id);
    state.flow.splice(parentIdx + 1, 0, rule.question);
  }
}

function goToNextQuestion() {
  transitionTo(() => {
    if (state.questionIndex < state.flow.length - 1) {
      state.questionIndex += 1;
    } else {
      state.step = "name";
    }
  });
}

// ---------- Nombre ----------
function renderNameCapture() {
  const el = document.createElement("div");
  el.className = "screen";
  const t = TEXTOS.NAME_CAPTURE;
  el.innerHTML = `
    ${guia("¡Ya casi aterrizamos!", "guino")}
    <h2 class="question-text">${t.headline}</h2>
    <p class="intro-sub" style="margin-bottom:20px;">${t.sub}</p>
    <label class="campo-etiqueta" for="nameInput">Tu nombre <span>(opcional)</span></label>
    <input type="text" class="name-input" id="nameInput" placeholder="${t.placeholder}" value="${escapar(state.userName)}" autocomplete="off" maxlength="60" />
    <p class="quiz-aviso">${t.aviso}</p>
    <button class="btn-primary" id="nameContinueBtn">${t.ctaContinue}</button>
    <button class="skip-btn" id="nameSkipBtn">${t.ctaSkip}</button>
  `;

  const input = el.querySelector("#nameInput");
  el.querySelector("#nameContinueBtn").addEventListener("click", () => {
    state.userName = input.value.trim();
    irAlResultado();
  });
  el.querySelector("#nameSkipBtn").addEventListener("click", () => {
    state.userName = "";
    irAlResultado();
  });

  return el;
}

// ---------- Cargando: barra que se llena, pasos que cambian y ¡puf! ----------
const PASOS_CARGANDO = [
  "Revisando tu trabajo y tus estudios",
  "Revisando tus lazos familiares",
  "Revisando tus viajes",
  "Preparando tu resultado",
];
const DURACION_CARGANDO = 3600;

function irAlResultado() {
  transitionTo(() => {
    ensureCaseNumber();
    enviarTest();
    state.step = MENOS_MOVIMIENTO ? "result" : "revisando";
  });
}

function renderRevisando() {
  const el = document.createElement("div");
  el.className = "screen revisando";
  el.innerHTML = `
    <div class="revisando-pista" aria-hidden="true">
      <div class="revisando-giro">${Avioncito.conEstela({ expresion: "pensando", halo: false })}</div>
      <b class="revisando-pct">0%</b>
    </div>
    <p class="revisando-titulo">Cargando tu resultado</p>
    <div class="revisando-barra" aria-hidden="true"><i></i></div>
    <p class="revisando-paso" role="status">${PASOS_CARGANDO[0]}<span>.</span><span>.</span><span>.</span></p>
  `;
  const pct = el.querySelector(".revisando-pct");
  const barra = el.querySelector(".revisando-barra i");
  const paso = el.querySelector(".revisando-paso");
  const inicio = performance.now();
  let pasoActual = 0;
  const tic = (ahora) => {
    if (state.step !== "revisando" || !document.body.contains(el)) return;
    const x = Math.min(1, (ahora - inicio) / DURACION_CARGANDO);
    // Arranca rápido, se frena al final (como una carga de verdad).
    const v = Math.round((1 - Math.pow(1 - x, 2.2)) * 100);
    pct.textContent = `${v}%`;
    barra.style.width = `${v}%`;
    const n = Math.min(PASOS_CARGANDO.length - 1, Math.floor(x * PASOS_CARGANDO.length));
    if (n !== pasoActual) {
      pasoActual = n;
      paso.classList.remove("cambia");
      void paso.offsetWidth;
      paso.classList.add("cambia");
      paso.innerHTML = `${PASOS_CARGANDO[n]}<span>.</span><span>.</span><span>.</span>`;
    }
    if (x < 1) return requestAnimationFrame(tic);
    // ¡Puf! destello, chispas y sale el resultado.
    el.classList.add("puf");
    const caja = el.querySelector(".revisando-pista").getBoundingClientRect();
    chispas(caja.left + caja.width / 2, caja.top + caja.height / 2, 24);
    setTimeout(() => {
      if (state.step !== "revisando") return;
      state.step = "result";
      render();
    }, 420);
  };
  requestAnimationFrame(tic);
  // Seguro: si el navegador frena la animación, el resultado sale igual.
  setTimeout(() => {
    if (state.step !== "revisando" || !document.body.contains(el)) return;
    state.step = "result";
    render();
  }, DURACION_CARGANDO + 1200);
  return el;
}

// ---------- Resultado ----------
function recomendaciones(respuestas) {
  const actividad = respuestas.q4_situacion;
  const negacion = ["una_vez", "mas_de_una"].includes(respuestas.q10_negacion);
  return {
    laboral: actividad.includes("estudiante")
      ? "Revisa tu calendario de clases y anota cuándo retomas los estudios."
      : actividad.includes("no_trabajo")
        ? "Describe tu rutina actual y anota qué compromisos retomarás al regresar."
        : "Anota desde cuándo trabajas, tus tareas habituales y las fechas en que puedes ausentarte.",
    familiar: respuestas.q7_hijos === "viajarian"
      ? "Anota quién viajará con los menores y revisa las fechas del calendario escolar."
      : respuestas.q9b_tiempo_familia
        ? "Aclara a qué familiares visitarás, dónde te alojarás y cuánto durará la visita."
        : "Anota quién viaja contigo y qué responsabilidades debes organizar durante tu ausencia.",
    historial: negacion
      ? "Localiza las comunicaciones de negativas anteriores y anota las fechas y los cambios desde entonces."
      : respuestas.q11_viajes === "nunca"
        ? "Prepara un itinerario tentativo con el motivo del viaje, las ciudades y la fecha de regreso."
        : "Repasa tus viajes anteriores y contrasta las fechas de entrada y salida con tus registros.",
  };
}

function renderResult() {
  const result = computeResult(state.answers);
  const el = document.createElement("div");
  el.className = "screen resultado-sale";
  const t = TEXTOS.RESULT;
  const consejos = recomendaciones(state.answers);
  const pillarRows = Object.keys(PILLARS)
    .map((key) => {
      const tier = getPillarTier(result.pillarScores[key], result.pillarMax[key]);
      return `
      <div class="pillar-row pillar-summary ${tier}">
        <div class="pillar-row-label"><span>${PILLARS[key].label}</span><span>${tier === "fuerte" ? "Claro" : "Por revisar"}</span></div>
        <p class="pillar-tier-note ${tier}">${tier === "fuerte" ? t.pillarTierNote.fuerte : consejos[key] || t.pillarTierNote[tier]}</p>
      </div>`;
    })
    .join("");
  const expresion = { fuerte: "feliz", medio: "guino", riesgo: "pensando" }[result.band] || "feliz";

  el.innerHTML = `
    <div class="resultado-avion av-entrando"><div class="av-flotando">${Avioncito.conEstela({ expresion })}</div></div>
    <article class="pase">
      <div class="pase-cabeza"><strong>Pase de evaluación</strong><span>Tu Viaje Legal 360</span></div>
      <div class="pase-datos">
        <div class="pase-dato"><small>Pasajero</small><b>${escapar(state.userName) || "Viajero"}</b></div>
        <div class="pase-dato"><small>Referencia</small><b>#${state.caseNumber}</b></div>
        <div class="pase-dato"><small>Destino</small><b>Estados Unidos</b></div>
        <div class="pase-dato"><small>Visa</small><b>B1/B2</b></div>
      </div>
      <div class="pase-corte" aria-hidden="true"><i></i><i></i></div>
      <div class="pase-cuerpo">
        <h2 class="result-band ${result.band}">${t.bandLabels[result.band]}</h2>
        <p class="result-tagline">${t.bandTaglines[result.band]}</p>
        <div class="pillars-chart">${pillarRows}</div>
        <div class="risk-card">${t.nextStep}</div>
      </div>
    </article>
    <div class="result-actions">
      <p class="quiz-envio" id="envioEstado" role="status" hidden></p>
      <button class="btn-primary" id="agendarBtn">${t.ctaAgendar}</button>
      <button class="btn-secundario-quiz" id="whatsappBtn">${t.ctaWhatsapp}</button>
      <button class="share-btn" id="shareBtn">${t.ctaShare}</button>
    </div>
  `;

  mostrarEnvio(el.querySelector("#envioEstado"));
  el.querySelector("#agendarBtn").addEventListener("click", irAAgendar);
  el.querySelector("#whatsappBtn").addEventListener("click", openWhatsapp);
  el.querySelector("#shareBtn").addEventListener("click", shareTest);

  const cantidad = { fuerte: 90, medio: 45, riesgo: 0 }[result.band] || 0;
  if (cantidad) setTimeout(() => confeti(cantidad), 350);
  return el;
}

function codigoPerfil() {
  return `${encodeResultForWhatsapp(computeResult(state.answers))} r=${encodeAnswersForAdvisor(state.answers)}`;
}

function irAAgendar() {
  try {
    sessionStorage.setItem("perfil_quiz_pendiente", codigoPerfil());
    sessionStorage.setItem("nombre_quiz_pendiente", state.userName);
  } catch {
    // La agenda funciona también sin almacenamiento local.
  }
  const params = new URLSearchParams();
  params.set("servicio", "orientacion");
  params.set("pais", "usa");
  params.set("categoria", "no-inmigrante");
  params.set("caso", "b1-b2");
  params.set("origen", "evaluacion");
  window.location.href = `agendar.html?${params.toString()}`;
}

// Todo test terminado se registra solo (decisión de Gedalías, 29 dic 2026):
// mucha gente saca una captura y no toca nada más. Se envía mientras sale la
// pantalla de carga; si falla, reintenta y vuelve a probar al volver el internet.
const ESPERAS_ENVIO = [0, 2000, 6000, 15000];
let envioEnCurso = false;

async function enviarTest() {
  if (envioEnCurso) return;
  envioEnCurso = true;
  state.testEnviado = false;
  for (const espera of ESPERAS_ENVIO) {
    if (espera) await new Promise((r) => setTimeout(r, espera));
    if (await registrarTest()) break;
  }
  envioEnCurso = false;
  mostrarEnvio(document.getElementById("envioEstado"));
}

window.addEventListener("online", () => {
  if (state.step === "result" && !state.testEnviado) enviarTest();
});

// Solo dice que llegó cuando el servidor lo confirmó.
function mostrarEnvio(linea) {
  if (!linea) return;
  linea.hidden = !state.testEnviado;
  linea.textContent = state.testEnviado ? `✓ El equipo ya tiene tu resultado. Tu referencia es #${state.caseNumber}.` : "";
}

// Devuelve true solo si el servidor confirmó que lo guardó.
async function registrarTest() {
  const destino = typeof REGISTRO_TEST_URL !== "undefined"
    ? { url: REGISTRO_TEST_URL, key: REGISTRO_TEST_KEY }
    : typeof DEMO_PUBLICA === "undefined" && typeof SUPABASE_URL !== "undefined"
      ? { url: SUPABASE_URL, key: SUPABASE_ANON_KEY }
      : null;
  if (!destino) return false;
  try {
    const respuesta = await fetch(`${destino.url}/rest/v1/rpc/visas_registrar_test`, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json", apikey: destino.key, Authorization: `Bearer ${destino.key}` },
      body: JSON.stringify({
        p_referencia: String(state.caseNumber || ""),
        p_nombre: state.userName || null,
        p_codigo: codigoPerfil(),
      }),
    });
    const datos = await respuesta.json();
    state.testEnviado = respuesta.ok && datos?.ok === true;
  } catch (e) {
    state.testEnviado = false; // Sin registro el chat sigue funcionando.
  }
  return state.testEnviado;
}

function openWhatsapp() {
  let message = TEXTOS.RESULT.whatsappIntro;
  message += ` Mi resultado: ${TEXTOS.RESULT.bandLabels[computeResult(state.answers).band]}. Referencia #${state.caseNumber}`;
  const url = `https://wa.me/${TEXTOS.WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

async function shareTest() {
  const t = TEXTOS.RESULT;
  const shareData = {
    title: TEXTOS.BRAND_NAME,
    text: t.shareText,
    url: new URL("evaluacion.html", window.location.href).href,
  };

  if (navigator.share) {
    try {
      await navigator.share(shareData);
    } catch (e) {
      // usuario canceló el share — no hacer nada
    }
  } else {
    try {
      await navigator.clipboard.writeText(shareData.url);
      alert("Link copiado. ¡Compártelo!");
    } catch (e) {
      alert(shareData.url);
    }
  }
}

render();
