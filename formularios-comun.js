// formularios-comun.js — lo que comparten los formularios largos del
// expediente (DS-260, I-130…): el registro de formularios y las ayudas de
// fechas. Cada <tipo>-preguntas.js se suma a FORMULARIOS_LARGOS.
//
// Tipos de pregunta: texto · fecha · telefono · correo · direccion · lista ·
//   si_no (con si_si = detalle si dice Sí) · opciones · varias (marca varias)
//   historial: lista con fechas desde/hasta. "desde": "16" (cumpleaños 16,
//              con la fecha de la pregunta "nacimiento") o "5" (hace 5 años).
//   personas:  nombre + fecha de nacimiento (hijastro: true = casilla "es hijastro/a").
// Opcionales: si: [id, [valores]] (sale solo si…) · futura (fecha después de hoy)
//   · obligatoria (sin "No aplica") · ayuda.

const FORMULARIOS_LARGOS = {};

// ¿Esta pregunta aplica, según lo que ya respondió?
function formAplica(p, respuestas) {
  if (!p.si) return true;
  const [id, valores] = p.si;
  const r = respuestas[id];
  const v = r && typeof r === "object" ? r.v : r;
  return valores.includes(v);
}

const MESES_FORM = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// "2006-03" → "marzo 2006"; "actual" → "hoy"
function formMes(ym) {
  if (ym === "actual") return "hoy";
  const [a, m] = String(ym || "").split("-").map(Number);
  return a && m ? `${MESES_FORM[m - 1]} ${a}` : "";
}

// Fecha (YYYY-MM-DD) → texto largo: "12 de marzo de 2006"
function formFecha(iso) {
  const [a, m, d] = String(iso || "").split("-").map(Number);
  return a && m && d ? `${d} de ${MESES_FORM[m - 1]} de ${a}` : "";
}

// Desde dónde tiene que cubrir un historial: { fecha: "YYYY-MM-DD", ym: "YYYY-MM" } o null.
function formInicio(p, respuestas, hoy = new Date()) {
  if (p.desde === "16") {
    const nac = typeof respuestas[p.nacimiento] === "string" ? respuestas[p.nacimiento] : "";
    const [a, m, d] = nac.split("-").map(Number);
    if (!a || !m || !d) return null;
    const fecha = `${a + 16}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return { fecha, ym: fecha.slice(0, 7) };
  }
  if (p.desde === "5") {
    const a = hoy.getFullYear() - 5, m = hoy.getMonth() + 1, d = hoy.getDate();
    const fecha = `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return { fecha, ym: fecha.slice(0, 7) };
  }
  return null;
}

// Huecos entre el inicio y hoy que ninguna entrada cubre, por meses.
// Devuelve [{ desde: "YYYY-MM", hasta: "YYYY-MM" }]
function formHuecos(items, inicioYm, hoy = new Date()) {
  if (!inicioYm) return [];
  const num = (ym) => { const [a, m] = ym.split("-").map(Number); return a * 12 + (m - 1); };
  const ym = (n) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
  const fin = hoy.getFullYear() * 12 + hoy.getMonth();
  const rangos = (items || [])
    .filter((i) => i.desde)
    .map((i) => [num(i.desde), i.hasta === "actual" || !i.hasta ? fin : num(i.hasta)])
    .sort((x, y) => x[0] - y[0]);
  const huecos = [];
  let cursor = num(inicioYm);
  for (const [a, b] of rangos) {
    if (a > cursor) huecos.push({ desde: ym(cursor), hasta: ym(a - 1) });
    cursor = Math.max(cursor, b + 1);
  }
  if (cursor <= fin) huecos.push({ desde: ym(cursor), hasta: ym(fin) });
  // Un mes suelto entre mudanzas no es un hueco de verdad.
  return huecos.filter((h) => num(h.hasta) - num(h.desde) >= 1);
}

// Respuesta en texto, para el panel y la revisión.
function formTexto(p, valor) {
  if (valor === undefined) return "";
  if (valor?.na) return "No aplica";
  if (p.tipo === "fecha" && typeof valor === "string") return formFecha(valor) || valor;
  if (typeof valor === "string") return valor;
  if (p.tipo === "historial") {
    return (valor.items || []).map((i) => {
      const datos = p.campos.map(([k, etiqueta]) => (i[k] ? (p.campos.length > 1 ? `${etiqueta}: ${i[k]}` : i[k]) : "")).filter(Boolean).join(" · ");
      return `${formMes(i.desde)} – ${formMes(i.hasta)}: ${datos}`;
    }).join("\n");
  }
  if (p.tipo === "personas") {
    return (valor.items || []).map((i) => `${i.nombre}${i.hijastro ? " (hijastro/a)" : ""}${i.nacimiento ? ` · ${formFecha(i.nacimiento)}` : ""}`).join("\n");
  }
  if (p.tipo === "varias") return (valor.v || []).join(", ");
  const v = valor?.v === "si" ? "Sí" : valor?.v === "no" ? "No" : valor?.v ?? "";
  return valor?.det ? `${v}. ${valor.det}` : v;
}
