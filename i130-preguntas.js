// i130-preguntas.js — el cuestionario I-130 (iniciar la petición).
//
// Sale de la lista de Gedalías (20 dic 2026): datos del peticionario (el que
// pide, en EE. UU.) y del beneficiario (al que piden), y el contacto de los
// dos. Lo llena el cliente del expediente; por eso las preguntas hablan "del
// peticionario" y "del beneficiario", no de "tú".
// Las respuestas se guardan por "id": no renumerar ni reutilizar ids.
// Los tipos de pregunta están explicados en formularios-comun.js.

(() => {
  const OJOS = ["Negros", "Marrones", "Avellana", "Verdes", "Azules", "Grises", "Otro"];
  const PELO = ["Negro", "Castaño", "Rubio", "Pelirrojo", "Canoso o gris", "Blanco", "Calvo", "Otro"];
  const RAZA = ["Blanca", "Negra o afroamericana", "Asiática", "Indígena americana o nativa de Alaska", "Nativa de Hawái o de otras islas del Pacífico"];
  const CIVIL = ["Soltero/a", "Casado/a", "Divorciado/a", "Viudo/a", "Separado/a"];
  const CASADO = ["Casado/a", "Separado/a"];

  // Lo que se pregunta igual a los dos. q = "del peticionario" / "del beneficiario".
  function persona(x, q, s) {
    return [
      { id: `${x}_10`, seccion: `${s}_dir`, texto: `Dirección física actual ${q}`, tipo: "direccion", ayuda: "Calle, número, apartamento, ciudad, estado o provincia, código postal y país." },
      { id: `${x}_11`, seccion: `${s}_dir`, texto: `¿Recibe el correo en esa misma dirección?`, tipo: "si_no" },
      { id: `${x}_12`, seccion: `${s}_dir`, texto: `Dirección postal ${q}`, tipo: "direccion", si: [`${x}_11`, ["no"]], ayuda: "Donde le llegan las cartas." },
      { id: `${x}_13`, seccion: `${s}_dir`, texto: `Dónde ha vivido ${q} en los últimos 5 años`, tipo: "historial", desde: "5",
        campos: [["direccion", "Dirección (calle, número, ciudad y país)", "largo"]], hasta_hoy: "Vive ahí ahora", nombre_item: "dirección",
        guia: "Empieza por la de hace 5 años y sigue hasta la de ahora, cada una con sus fechas.", hueco: "¿Dónde vivía en esas fechas?" },

      { id: `${x}_20`, seccion: `${s}_familia`, texto: `Estado civil ${q}`, tipo: "opciones", opciones: CIVIL },
      { id: `${x}_21`, seccion: `${s}_familia`, texto: `Nombre completo de su esposo o esposa`, tipo: "texto", si: [`${x}_20`, CASADO] },
      { id: `${x}_22`, seccion: `${s}_familia`, texto: `Fecha de nacimiento de su esposo o esposa`, tipo: "fecha", si: [`${x}_20`, CASADO] },
      { id: `${x}_23`, seccion: `${s}_familia`, texto: `Fecha del matrimonio`, tipo: "fecha", si: [`${x}_20`, CASADO] },
      { id: `${x}_24`, seccion: `${s}_familia`, texto: `¿Cuántas veces se casó antes? (sin contar el matrimonio de ahora)`, tipo: "opciones", opciones: ["Ninguna", "1 vez", "2 veces", "3 o más"] },
      { id: `${x}_25`, seccion: `${s}_familia`, texto: `Nombre de cada persona con la que estuvo casado antes`, tipo: "lista", si: [`${x}_24`, ["1 vez", "2 veces", "3 o más"]],
        ayuda: "Una por línea, con la fecha en que terminó el matrimonio (divorcio o muerte). Ejemplo: Ana Pérez · divorcio 2015" },
      { id: `${x}_26`, seccion: `${s}_familia`, texto: `¿Tiene hijos? (cuenta también los hijastros)`, tipo: "si_no" },
      { id: `${x}_27`, seccion: `${s}_familia`, texto: `Sus hijos`, tipo: "personas", si: [`${x}_26`, ["si"]], hijastro: true, nombre_item: "hijo o hija",
        ayuda: "Todos, con nombre completo y fecha de nacimiento. Marca si es hijastro o hijastra." },

      { id: `${x}_30`, seccion: `${s}_trabajo`, texto: `¿Ha trabajado en los últimos 5 años?`, tipo: "si_no", ayuda: "Cuenta también si trabaja ahora mismo." },
      { id: `${x}_31`, seccion: `${s}_trabajo`, texto: `Dónde ha trabajado en los últimos 5 años`, tipo: "historial", desde: "5", si: [`${x}_30`, ["si"]],
        campos: [["empresa", "Nombre de la empresa"], ["direccion", "Dirección de la empresa", "largo"], ["telefono", "Teléfono de la empresa", "tel"], ["puesto", "Su puesto (qué hace ahí)"]],
        hasta_hoy: "Trabaja ahí ahora", nombre_item: "trabajo",
        guia: "Empieza por el trabajo de ahora y agrega los anteriores, cada uno con sus fechas.", hueco: "Si no trabajó en esas fechas, está bien: sigue." },

      { id: `${x}_40`, seccion: `${s}_fisico`, texto: `Etnia ${q}`, tipo: "opciones", opciones: ["Hispano o latino", "No hispano ni latino"], ayuda: "Los dominicanos marcan «Hispano o latino»." },
      { id: `${x}_41`, seccion: `${s}_fisico`, texto: `Raza ${q}`, tipo: "varias", opciones: RAZA, ayuda: "Puede marcar varias." },
      { id: `${x}_42`, seccion: `${s}_fisico`, texto: `¿Cuánto mide?`, tipo: "texto", ayuda: "Ejemplo: 5 pies 7 pulgadas, o 1.70 metros." },
      { id: `${x}_43`, seccion: `${s}_fisico`, texto: `¿Cuánto pesa?`, tipo: "texto", ayuda: "Ejemplo: 160 libras." },
      { id: `${x}_44`, seccion: `${s}_fisico`, texto: `Color de ojos`, tipo: "opciones", opciones: OJOS },
      { id: `${x}_45`, seccion: `${s}_fisico`, texto: `Color de pelo`, tipo: "opciones", opciones: PELO },
    ];
  }

  FORMULARIOS_LARGOS.i130 = {
    nombre: "I-130",
    titulo: "Formulario de la petición (I-130)",
    intro: "Este es el formulario para iniciar la petición (I-130). Tiene dos partes: los datos del peticionario (el que pide) y los del beneficiario (al que piden).",
    consejo: "Ten a mano el pasaporte del beneficiario y la tarjeta de residencia o el pasaporte americano del peticionario.",
    secciones: [
      ["peticion", "La petición"],
      ["p_datos", "Peticionario: datos"],
      ["p_estatus", "Peticionario: estatus en EE. UU."],
      ["p_dir", "Peticionario: direcciones"],
      ["p_familia", "Peticionario: matrimonio e hijos"],
      ["p_trabajo", "Peticionario: trabajo"],
      ["p_fisico", "Peticionario: cómo es"],
      ["b_datos", "Beneficiario: datos"],
      ["b_dir", "Beneficiario: direcciones"],
      ["b_familia", "Beneficiario: matrimonio e hijos"],
      ["b_trabajo", "Beneficiario: trabajo"],
      ["b_fisico", "Beneficiario: cómo es"],
      ["b_migra", "Beneficiario: historial migratorio"],
      ["contacto", "Contacto de los dos"],
    ],
    preguntas: [
      { id: "a01", seccion: "peticion", texto: "¿A quién pide el peticionario?", tipo: "opciones", opciones: ["Esposo o esposa", "Papá", "Mamá", "Hijo o hija", "Hermano o hermana", "Hijastro o hijastra"] },

      { id: "p01", seccion: "p_datos", texto: "Nombre completo del peticionario", tipo: "texto", ayuda: "La persona en EE. UU. que hace la petición. Nombres y apellidos." },
      { id: "p02", seccion: "p_datos", texto: "Fecha de nacimiento del peticionario", tipo: "fecha" },
      { id: "p03", seccion: "p_datos", texto: "Ciudad y país donde nació el peticionario", tipo: "texto" },
      { id: "p04", seccion: "p_datos", texto: "Sexo del peticionario", tipo: "opciones", opciones: ["Hombre", "Mujer"] },

      { id: "p05", seccion: "p_estatus", texto: "¿El peticionario es ciudadano americano o residente?", tipo: "opciones", opciones: ["Ciudadano americano", "Residente permanente"] },
      { id: "p06", seccion: "p_estatus", texto: "Número de residencia (A-Number)", tipo: "texto", si: ["p05", ["Residente permanente"]], ayuda: "Sale en la tarjeta verde. Empieza con A y tiene 8 o 9 números." },
      { id: "p07", seccion: "p_estatus", texto: "Número de Social Security del peticionario", tipo: "texto", ayuda: "9 números." },
      { id: "p08", seccion: "p_estatus", texto: "¿El peticionario nació en Estados Unidos?", tipo: "si_no" },
      { id: "p09", seccion: "p_estatus", texto: "¿Con qué visa o estatus entró a Estados Unidos?", tipo: "texto", si: ["p08", ["no"]], ayuda: "Ejemplo: visa de residente (IR1), visa de turista B2…" },
      { id: "p10", seccion: "p_estatus", texto: "Fecha en que entró a Estados Unidos", tipo: "fecha", si: ["p08", ["no"]] },
      { id: "p11", seccion: "p_estatus", texto: "Ciudad por donde entró", tipo: "texto", si: ["p08", ["no"]], ayuda: "El aeropuerto o la frontera. Ejemplo: Nueva York (JFK)." },

      ...persona("p", "del peticionario", "p"),

      { id: "b01", seccion: "b_datos", texto: "Nombre completo del beneficiario", tipo: "texto", ayuda: "La persona a la que piden. Tal como sale en su pasaporte." },
      { id: "b02", seccion: "b_datos", texto: "Fecha de nacimiento del beneficiario", tipo: "fecha" },
      { id: "b03", seccion: "b_datos", texto: "Ciudad y país donde nació el beneficiario", tipo: "texto" },
      { id: "b04", seccion: "b_datos", texto: "Sexo del beneficiario", tipo: "opciones", opciones: ["Hombre", "Mujer"] },
      { id: "b05", seccion: "b_datos", texto: "Número de pasaporte del beneficiario", tipo: "texto" },
      { id: "b06", seccion: "b_datos", texto: "Fecha en que le dieron el pasaporte", tipo: "fecha", ayuda: "Sale en la página de la foto: «Fecha de expedición»." },
      { id: "b07", seccion: "b_datos", texto: "Fecha en que se vence el pasaporte", tipo: "fecha", futura: true },

      ...persona("b", "del beneficiario", "b"),

      { id: "b50", seccion: "b_migra", texto: "¿El beneficiario ha estado alguna vez en Estados Unidos?", tipo: "si_no", si_si: "¿Con qué visa entró (o si entró sin papeles) y en qué fechas? Pon cada viaje." },
      { id: "b51", seccion: "b_migra", texto: "¿Ha tenido algún proceso de inmigración antes?", tipo: "si_no", si_si: "¿Qué proceso, cuándo y cómo terminó?" },
      { id: "b52", seccion: "b_migra", texto: "¿Alguien lo ha pedido antes?", tipo: "si_no", si_si: "¿Quién lo pidió y en qué año?" },
      { id: "b53", seccion: "b_migra", texto: "¿Lo han deportado, sacado de EE. UU. o le han negado la entrada?", tipo: "si_no", si_si: "¿Qué pasó y en qué año?" },
      { id: "b54", seccion: "b_migra", texto: "¿Ha tenido algún problema con la justicia en Estados Unidos?", tipo: "si_no", si_si: "¿Qué pasó y en qué año?" },

      { id: "c01", seccion: "contacto", texto: "Teléfono del peticionario", tipo: "telefono" },
      { id: "c02", seccion: "contacto", texto: "Correo del peticionario", tipo: "correo" },
      { id: "c03", seccion: "contacto", texto: "Teléfono del beneficiario", tipo: "telefono" },
      { id: "c04", seccion: "contacto", texto: "Correo del beneficiario", tipo: "correo" },
    ],
  };
})();
