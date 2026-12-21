// ds260-preguntas.js — el cuestionario DS-260 (6 pasos) que llena el cliente.
//
// Sale de la lista de Gedalías (20 dic 2026). Se juntaron dos cosas para no
// preguntar dos veces: las direcciones de los últimos 5 años van dentro de
// "desde los 16", y "¿papá y mamá están vivos?" va en la parte de cada uno.
// Las respuestas se guardan por "id": no renumerar ni reutilizar ids.
//
// Los tipos de pregunta están explicados en formularios-comun.js.

FORMULARIOS_LARGOS.ds260 = {
  nombre: "DS-260",
  titulo: "Tu formulario DS-260",
  intro: "Este es el formulario DS-260 de tu proceso de residencia (los 6 pasos).",
  consejo: "Ten a mano tu pasaporte. Piensa en dónde has vivido y trabajado: te ayudamos con las fechas.",
  secciones: [
  ["personal", "Datos personales"],
  ["contacto", "Contacto"],
  ["pasaporte", "Pasaporte"],
  ["direcciones", "Dónde has vivido"],
  ["trabajo", "Trabajo"],
  ["padres", "Tus padres"],
  ["familia", "Pareja e hijos"],
  ["peticionario", "Tu peticionario"],
  ["seguridad", "Preguntas finales"],
],
  preguntas: [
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

  { id: "r012", seccion: "direcciones", texto: "Las direcciones donde has vivido desde que cumpliste 16 años", tipo: "historial", desde: "16", nacimiento: "r002",
    campos: [["direccion", "Dirección (calle, número, sector, ciudad y país)", "largo"]], hasta_hoy: "Vivo aquí ahora", nombre_item: "dirección", hueco: "¿Dónde vivías en esas fechas?" },

  { id: "r013", seccion: "trabajo", texto: "¿Has trabajado en los últimos 5 años?", tipo: "si_no", ayuda: "Cuenta también si trabajas ahora mismo." },
  { id: "r014", seccion: "trabajo", texto: "Dónde has trabajado en los últimos 5 años", tipo: "historial", desde: "5", si: ["r013", ["si"]],
    campos: [["empresa", "Nombre de la empresa"], ["direccion", "Dirección de la empresa", "largo"], ["telefono", "Teléfono de la empresa", "tel"], ["puesto", "¿Qué haces ahí? (tu puesto)"]],
    hasta_hoy: "Trabajo aquí ahora", nombre_item: "trabajo",
    guia: "Si trabajaste en varios sitios, pon cada uno con sus fechas.", hueco: "Si no trabajaste en esas fechas, está bien: sigue." },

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
],
};
