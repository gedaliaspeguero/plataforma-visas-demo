// ds260-preguntas.js — el cuestionario DS-260 (6 pasos) que llena el cliente.
//
// Sale de la lista de Gedalia (20 dic 2026). Se juntaron dos cosas para no
// preguntar dos veces: las direcciones de los últimos 5 años van dentro de
// "desde los 16", y "¿papá y mamá están vivos?" va en la parte de cada uno.
// Las respuestas se guardan por "id": no renumerar ni reutilizar ids.
//
// Tipos nuevos frente al DS-160:
//   historial: lista de cosas con fechas desde/hasta (direcciones, trabajos).
//              "desde" dice de dónde arranca: "16" (cumpleaños 16) o "5" (hace 5 años).
//   personas:  lista de personas con nombre y fecha de nacimiento (hijos).
//   si:        la pregunta sale solo si otra se respondió así.
//   futura:    fecha que puede ser después de hoy (vencimiento del pasaporte).

const DS260_SECCIONES = [
  ["personal", "Datos personales"],
  ["contacto", "Contacto"],
  ["pasaporte", "Pasaporte"],
  ["direcciones", "Dónde has vivido"],
  ["trabajo", "Trabajo"],
  ["padres", "Tus padres"],
  ["familia", "Pareja e hijos"],
  ["peticionario", "Tu peticionario"],
  ["seguridad", "Preguntas finales"],
];

const DS260_PREGUNTAS = [
  { id: "r001", seccion: "personal", texto: "Tu nombre completo, tal como sale en el pasaporte", tipo: "texto", ayuda: "Nombres y apellidos." },
  { id: "r002", seccion: "personal", texto: "Tu fecha de nacimiento", tipo: "fecha", obligatoria: true },
  { id: "r003", seccion: "personal", texto: "¿Te has cambiado el nombre o has usado otro nombre?", tipo: "si_no", si_si: "¿Qué nombre y por qué? (matrimonio, corrección de acta…)" },

  { id: "r004", seccion: "contacto", texto: "Tu teléfono", tipo: "telefono" },
  { id: "r005", seccion: "contacto", texto: "Tu correo electrónico", tipo: "correo" },
  { id: "r006", seccion: "contacto", texto: "Tus redes sociales (las que tengas)", tipo: "lista", ayuda: "Una por línea. Ejemplo: Instagram · @usuario" },

  { id: "r007", seccion: "pasaporte", texto: "Número de pasaporte", tipo: "texto" },
  { id: "r008", seccion: "pasaporte", texto: "Fecha en que te dieron el pasaporte", tipo: "fecha", ayuda: "Sale en la página de la foto: «Fecha de expedición»." },
  { id: "r009", seccion: "pasaporte", texto: "Fecha en que se vence el pasaporte", tipo: "fecha", futura: true },
  { id: "r010", seccion: "pasaporte", texto: "¿Has tenido otro pasaporte antes?", tipo: "si_no", si_si: "Número (si lo tienes) y de qué año era" },
  { id: "r011", seccion: "pasaporte", texto: "¿Tienes otra nacionalidad?", tipo: "si_no", si_si: "¿De qué país? Si tienes pasaporte de ese país, pon el número" },

  { id: "r012", seccion: "direcciones", texto: "Las direcciones donde has vivido desde que cumpliste 16 años", tipo: "historial", desde: "16",
    campos: [["direccion", "Dirección (calle, número, sector, ciudad y país)", "largo"]], hasta_hoy: "Vivo aquí ahora", nombre_item: "dirección" },

  { id: "r013", seccion: "trabajo", texto: "¿Has trabajado en los últimos 5 años?", tipo: "si_no", ayuda: "Cuenta también si trabajas ahora mismo." },
  { id: "r014", seccion: "trabajo", texto: "Dónde has trabajado en los últimos 5 años", tipo: "historial", desde: "5", si: ["r013", ["si"]],
    campos: [["empresa", "Nombre de la empresa"], ["direccion", "Dirección de la empresa", "largo"], ["telefono", "Teléfono de la empresa", "tel"], ["puesto", "¿Qué haces ahí? (tu puesto)"]],
    hasta_hoy: "Trabajo aquí ahora", nombre_item: "trabajo" },

  { id: "r015", seccion: "padres", texto: "Nombre completo de tu papá", tipo: "texto" },
  { id: "r016", seccion: "padres", texto: "Fecha de nacimiento de tu papá", tipo: "fecha" },
  { id: "r017", seccion: "padres", texto: "¿Tu papá está vivo?", tipo: "si_no", si_si: "¿Dónde vive? (dirección completa)" },
  { id: "r018", seccion: "padres", texto: "Nombre completo de tu mamá", tipo: "texto", ayuda: "Con sus apellidos de soltera." },
  { id: "r019", seccion: "padres", texto: "Fecha de nacimiento de tu mamá", tipo: "fecha" },
  { id: "r020", seccion: "padres", texto: "¿Tu mamá está viva?", tipo: "si_no", si_si: "¿Dónde vive? (dirección completa)" },

  { id: "r021", seccion: "familia", texto: "Estado civil", tipo: "opciones", opciones: ["Soltero/a", "Casado/a", "Unión libre", "Divorciado/a", "Viudo/a"] },
  { id: "r022", seccion: "familia", texto: "Nombre completo de tu pareja", tipo: "texto", si: ["r021", ["Casado/a", "Unión libre"]] },
  { id: "r023", seccion: "familia", texto: "Fecha de nacimiento de tu pareja", tipo: "fecha", si: ["r021", ["Casado/a", "Unión libre"]] },
  { id: "r024", seccion: "familia", texto: "¿Tienes hijos?", tipo: "si_no" },
  { id: "r025", seccion: "familia", texto: "Tus hijos", tipo: "personas", si: ["r024", ["si"]], nombre_item: "hijo o hija" },

  { id: "r026", seccion: "peticionario", texto: "Nombre completo de tu peticionario", tipo: "texto", ayuda: "La persona que te pidió (esposo, papá, hijo…)." },
  { id: "r027", seccion: "peticionario", texto: "Dirección de tu peticionario", tipo: "direccion", ayuda: "Calle, número, ciudad, estado y código postal." },
  { id: "r028", seccion: "peticionario", texto: "Teléfono de tu peticionario", tipo: "telefono" },
  { id: "r029", seccion: "peticionario", texto: "Correo de tu peticionario", tipo: "correo" },

  { id: "r030", seccion: "seguridad", texto: "¿Te han deportado alguna vez de algún país?", tipo: "si_no", si_si: "¿De qué país, en qué año y por qué?" },
  { id: "r031", seccion: "seguridad", texto: "¿Has vivido más de 3 meses en otro país?", tipo: "si_no", si_si: "¿Qué país y desde cuándo hasta cuándo?" },
  { id: "r032", seccion: "seguridad", texto: "¿Has tenido problemas con la justicia? (arrestos, juicios, condenas)", tipo: "si_no", si_si: "Cuéntanos qué pasó y en qué año" },
];

// ¿Esta pregunta aplica, según lo que ya respondió?
function ds260Aplica(p, respuestas) {
  if (!p.si) return true;
  const [id, valores] = p.si;
  const r = respuestas[id];
  const v = r && typeof r === "object" ? r.v : r;
  return valores.includes(v);
}

const MESES_DS260 = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// "2006-03" → "marzo 2006"; "actual" → "hoy"
function ds260Mes(ym) {
  if (ym === "actual") return "hoy";
  const [a, m] = String(ym || "").split("-").map(Number);
  return a && m ? `${MESES_DS260[m - 1]} ${a}` : "";
}

// Fecha (YYYY-MM-DD) → texto largo: "12 de marzo de 2006"
function ds260Fecha(iso) {
  const [a, m, d] = String(iso || "").split("-").map(Number);
  return a && m && d ? `${d} de ${MESES_DS260[m - 1]} de ${a}` : "";
}

// Desde dónde tiene que cubrir un historial: { fecha: "YYYY-MM-DD", ym: "YYYY-MM" } o null.
function ds260Inicio(p, respuestas, hoy = new Date()) {
  if (p.desde === "16") {
    const nac = typeof respuestas.r002 === "string" ? respuestas.r002 : "";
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
function ds260Huecos(items, inicioYm, hoy = new Date()) {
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
function ds260Texto(p, valor) {
  if (valor === undefined) return "";
  if (valor?.na) return "No aplica";
  if (p.tipo === "fecha" && typeof valor === "string") return ds260Fecha(valor) || valor;
  if (typeof valor === "string") return valor;
  if (p.tipo === "historial") {
    return (valor.items || []).map((i) => {
      const datos = p.campos.map(([k, etiqueta]) => (i[k] ? (p.campos.length > 1 ? `${etiqueta}: ${i[k]}` : i[k]) : "")).filter(Boolean).join(" · ");
      return `${ds260Mes(i.desde)} – ${ds260Mes(i.hasta)}: ${datos}`;
    }).join("\n");
  }
  if (p.tipo === "personas") {
    return (valor.items || []).map((i) => `${i.nombre}${i.nacimiento ? ` · ${ds260Fecha(i.nacimiento)}` : ""}`).join("\n");
  }
  const v = valor?.v === "si" ? "Sí" : valor?.v === "no" ? "No" : valor?.v ?? "";
  return valor?.det ? `${v}. ${valor.det}` : v;
}
