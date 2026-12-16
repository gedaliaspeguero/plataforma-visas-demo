// camara-doc.js — Cámara guiada para enviar documentos desde "Mi expediente".
//
// Al tocar "Enviar documento" el cliente escoge qué va a enviar (cédula,
// pasaporte u hoja). Primero se le pide limpiar la cámara; luego la cámara se
// abre dentro de la página con un marco de la forma del documento. La foto se
// recorta al marco y se revisa (borrosa, oscura, reflejo) antes de enviarla.
// Si la cámara no abre (permiso negado, navegador viejo), se usa la cámara
// normal del celular y se revisa igual.
//
// Uso: const archivos = await enviarDocumentoGuiado({ pista: "Foto de tu pasaporte", tipo: "pasaporte" });
//      tipo = el que escogió la asesora al pedirlo; vacío = el cliente escoge.
//      → [File, …] o null si canceló.

(function () {
  const TIPOS = {
    cedula: {
      titulo: "Cédula o ID",
      detalle: "Cédula, licencia o tarjeta de residencia",
      forma: 85.6 / 54,
      caras: [
        { aviso: "Pon el frente de tu cédula dentro del marco", archivo: "Cédula (frente)" },
        { aviso: "Ahora voltéala: la parte de atrás", archivo: "Cédula (atrás)", saltar: "No tiene parte de atrás", distinta: true },
      ],
      brillo: true,
    },
    pasaporte: {
      titulo: "Pasaporte",
      detalle: "La página donde sale tu foto",
      forma: 125 / 88,
      caras: [{ aviso: "Abre el pasaporte en la página de tu foto y ponla dentro del marco", archivo: "Pasaporte" }],
      brillo: true,
    },
    hoja: {
      titulo: "Hoja o documento",
      detalle: "Carta, acta, estado de cuenta…",
      forma: 8.5 / 11,
      caras: [{ aviso: "Pon la hoja completa dentro del marco", archivo: "Documento" }],
      paginas: true,
    },
  };

  const ICONOS = {
    cedula: `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="11" width="38" height="26" rx="4"/><circle cx="17" cy="22" r="4.5"/><path d="M10.5 32c1.4-3.6 3.6-5 6.5-5s5.1 1.4 6.5 5M28 20h10M28 26h7"/></svg>`,
    pasaporte: `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="11" y="5" width="26" height="38" rx="3"/><circle cx="24" cy="20" r="6"/><path d="M18 20h12M24 14c2 2 2 10 0 12M24 14c-2 2-2 10 0 12M17 33h14"/></svg>`,
    hoja: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 5h17l9 9v29H12z"/><path d="M29 5v9h9M18 22h14M18 28h14M18 34h9"/></svg>`,
    archivo: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 14h12l4 5h16v22H8z"/><path d="M24 36V25M19 30l5-5 5 5"/></svg>`,
  };

  const MAX_LADO = 2200; // px del lado largo de la foto que se envía
  const esTactil = () => window.matchMedia("(pointer: coarse)").matches;

  // ---------- calidad de la foto ----------

  // Revisa una foto. Devuelve el problema más grave o null.
  // conMarco: la foto salió de la cámara con marco (se puede revisar el encuadre).
  function revisarCalidad(canvas, tipo, conMarco = true) {
    const ancho = 480;
    const alto = Math.max(8, Math.round((canvas.height / canvas.width) * ancho));
    const c = document.createElement("canvas");
    c.width = ancho;
    c.height = alto;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, ancho, alto);
    const px = ctx.getImageData(0, 0, ancho, alto).data;
    const gris = new Float32Array(ancho * alto);
    const histo = new Uint32Array(256);
    let suma = 0;
    let quemados = 0;
    for (let i = 0, j = 0; i < px.length; i += 4, j++) {
      const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      gris[j] = g;
      suma += g;
      histo[g | 0]++;
      if (g >= 252) quemados++;
    }
    const total = gris.length;
    const media = suma / total;
    const percentil = (p) => { let a = 0; for (let v = 0; v < 256; v++) { a += histo[v]; if (a >= total * p) return v; } return 255; };
    const rango = percentil(0.98) - percentil(0.02) + 1;

    // Suavizado 3x3: el granito de la cámara no cuenta como nitidez.
    const sm = new Float32Array(total);
    for (let y = 1; y < alto - 1; y++) {
      for (let x = 1; x < ancho - 1; x++) {
        const k = y * ancho + x;
        sm[k] = (gris[k - ancho - 1] + gris[k - ancho] + gris[k - ancho + 1] + gris[k - 1] + gris[k] + gris[k + 1] + gris[k + ancho - 1] + gris[k + ancho] + gris[k + ancho + 1]) / 9;
      }
    }
    // Bordes fuertes en cada dirección (una foto movida pierde los de una dirección).
    const gx = new Float32Array(total);
    const gy = new Float32Array(total);
    const hx = new Uint32Array(256);
    const hy = new Uint32Array(256);
    for (let y = 2; y < alto - 2; y++) {
      for (let x = 2; x < ancho - 2; x++) {
        const k = y * ancho + x;
        gx[k] = Math.abs(sm[k + 1] - sm[k - 1]);
        gy[k] = Math.abs(sm[k + ancho] - sm[k - ancho]);
        hx[Math.min(255, gx[k] | 0)]++;
        hy[Math.min(255, gy[k] | 0)]++;
      }
    }
    const fuerte = (h) => { const n = (ancho - 4) * (alto - 4); let a = 0; for (let v = 255; v >= 0; v--) { a += h[v]; if (a >= n * 0.005) return v; } return 0; };
    const nitidez = (100 * Math.min(fuerte(hx), fuerte(hy))) / rango;

    // Encuadre: el borde del documento tiene que verse cerca de cada lado del marco.
    // Un lado donde solo hay mesa (sin bordes) = el documento no llena el marco.
    const umbral = Math.max(6, rango * 0.08);
    const lado = (horizontal, desde, hasta) => {
      const largo = horizontal ? ancho : alto;
      let con = 0;
      let n = 0;
      for (let t = Math.round(largo * 0.12); t < largo * 0.88; t++) {
        n++;
        for (let u = desde; u < hasta; u++) {
          const k = horizontal ? u * ancho + t : t * ancho + u;
          if ((horizontal ? gy[k] : gx[k]) > umbral) { con++; break; }
        }
      }
      return con / n;
    };
    const bandaY = Math.max(3, Math.round(alto * 0.12));
    const bandaX = Math.max(3, Math.round(ancho * 0.12));
    // Color promedio de una zona (x0..x1, y0..y1 en fracciones).
    const color = (x0, x1, y0, y1) => {
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = Math.floor(y0 * alto); y < y1 * alto; y += 2) {
        for (let x = Math.floor(x0 * ancho); x < x1 * ancho; x += 2) {
          const i = (y * ancho + x) * 4;
          r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
        }
      }
      return [r / n, g / n, b / n];
    };
    const centro = color(0.3, 0.7, 0.3, 0.7);
    const distinto = (c) => Math.hypot(c[0] - centro[0], c[1] - centro[1], c[2] - centro[2]);
    // Un lado "vacío" = sin bordes ni letras Y de otro color que el documento (es la mesa).
    const lados = [
      [lado(true, 2, bandaY), color(0.15, 0.85, 0, 0.1)],
      [lado(true, alto - bandaY, alto - 2), color(0.15, 0.85, 0.9, 1)],
      [lado(false, 2, bandaX), color(0, 0.1, 0.15, 0.85)],
      [lado(false, ancho - bandaX, ancho - 2), color(0.9, 1, 0.15, 0.85)],
    ].map(([bordes, c]) => ({ bordes, distinto: distinto(c) }));
    const vacio = lados.some((l) => l.bordes < UMBRAL_ENCUADRE && l.distinto > 40);
    // Para la toma automática: el borde del documento se ve en los 4 lados.
    ultimaRevision = { bordesEnLos4: lados.every((l) => l.bordes >= UMBRAL_ENCUADRE), nitidez };
    window.__ultimaMedida = { media: Math.round(media), nitidez: Math.round(nitidez), encuadre: lados.map((l) => `${Math.round(100 * l.bordes)}/${Math.round(l.distinto)}`).join(" ") };

    const doc = { cedula: "La cédula", pasaporte: "El pasaporte", hoja: "La hoja" }[tipo] || "El documento";
    // Falta luz = hasta lo más claro sale oscuro (una tarjeta oscura con buena luz no cuenta).
    if (media < MEDIA_OSCURA && percentil(0.98) < 150) return { clave: "oscura", texto: "Salió muy oscura. Busca más luz y repítela." };
    if (TIPOS[tipo]?.brillo && quemados / total > 0.08) {
      return { clave: "reflejo", texto: "Tiene un reflejo de luz encima. Inclínala un poquito, sin flash, y repítela." };
    }
    if (nitidez < UMBRAL_NITIDEZ) return { clave: "borrosa", texto: "Salió borrosa. Limpia la cámara, aguanta el celular quieto y repítela." };
    if (conMarco && vacio) {
      return { clave: "encuadre", texto: `No se ve completo: pon las 4 esquinas de ${doc.toLowerCase()} justo en el marco y repítela.` };
    }
    return null;
  }
  const UMBRAL_NITIDEZ = 36;
  const MEDIA_OSCURA = 95;
  const UMBRAL_ENCUADRE = 0.35;
  let ultimaRevision = { bordesEnLos4: false, nitidez: 0 };
  const NOMBRE_CORTO = { cedula: "la cédula", pasaporte: "el pasaporte", hoja: "la hoja" };
  const TOMAS_SEGUIDAS = 3; // revisiones buenas seguidas (~0,75 s quieto) para tomarla sola

  // "Forma general" del documento en gris (16x10, muy suavizada): dónde está la
  // foto, los bloques de letras, el código. Aguanta que se mueva o tuerza un poco.
  function miniatura(canvas) {
    const W = 64, H = 40;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, W, H);
    const px = ctx.getImageData(0, 0, W, H).data;
    let g = new Float32Array(W * H);
    for (let i = 0, j = 0; i < px.length; i += 4, j++) g[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    // Suavizado (caja de 5x5, dos pasadas).
    for (let pasada = 0; pasada < 2; pasada++) {
      const o = new Float32Array(W * H);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          let t = 0, n = 0;
          for (let dy = -2; dy <= 2; dy++) {
            const yy = y + dy;
            if (yy < 0 || yy >= H) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const xx = x + dx;
              if (xx < 0 || xx >= W) continue;
              t += g[yy * W + xx]; n++;
            }
          }
          o[y * W + x] = t / n;
        }
      }
      g = o;
    }
    const w = 16, h = 10;
    const v = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let t = 0;
        for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) t += g[(y * 4 + dy) * W + x * 4 + dx];
        v[y * w + x] = t / 16;
      }
    }
    let m = 0;
    for (let j = 0; j < v.length; j++) m += v[j];
    m /= v.length;
    let d = 0;
    for (let j = 0; j < v.length; j++) { v[j] -= m; d += v[j] * v[j]; }
    d = Math.sqrt(d / v.length) || 1;
    for (let j = 0; j < v.length; j++) v[j] /= d;
    return v;
  }
  // ¿Es el mismo lado? Compara también al revés (tarjeta puesta de cabeza).
  function mismoLado(a, b) {
    let directo = 0, invertido = 0;
    const n = a.length;
    for (let j = 0; j < n; j++) { directo += a[j] * b[j]; invertido += a[j] * b[n - 1 - j]; }
    return Math.max(directo, invertido) / n > UMBRAL_MISMO_LADO;
  }
  const UMBRAL_MISMO_LADO = 0.6;

  function aJpeg(canvas) {
    return new Promise((ok) => canvas.toBlob((b) => ok(b), "image/jpeg", 0.88));
  }

  // Lienzo con la imagen escalada para que el lado largo no pase de MAX_LADO.
  function lienzo(fuente, sx, sy, sw, sh, maxLado = MAX_LADO) {
    const escala = Math.min(1, maxLado / Math.max(sw, sh));
    const c = document.createElement("canvas");
    c.width = Math.round(sw * escala);
    c.height = Math.round(sh * escala);
    c.getContext("2d").drawImage(fuente, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
  }

  // ---------- interfaz ----------

  function enviarDocumentoGuiado({ pista = "", tipo: tipoPedido = "" } = {}) {
    return new Promise((resolver) => {
      // En computadora no hay cámara de atrás: se escoge el archivo como siempre.
      if (!esTactil()) {
        escogerArchivo("application/pdf,image/*", false).then((f) => resolver(f ? [f] : null));
        return;
      }

      const raiz = document.createElement("div");
      raiz.className = "cam";
      raiz.setAttribute("role", "dialog");
      raiz.setAttribute("aria-modal", "true");
      document.body.appendChild(raiz);
      document.documentElement.classList.add("cam-abierta");

      let flujo = null; // MediaStream de la cámara
      let turnoCamara = 0; // cambia al salir de la cámara: apaga la revisión en vivo
      const fijo = Object.hasOwn(TIPOS, tipoPedido); // la asesora ya dijo qué es
      let tipo = fijo ? tipoPedido : null;
      let cara = 0;
      const listos = []; // archivos aceptados
      let huellaFrente = null; // miniatura del frente, para no aceptarlo otra vez como "atrás"

      const terminar = (resultado) => {
        turnoCamara++;
        apagarCamara();
        raiz.remove();
        document.documentElement.classList.remove("cam-abierta");
        resolver(resultado);
      };
      const apagarCamara = () => {
        if (flujo) flujo.getTracks().forEach((t) => t.stop());
        flujo = null;
      };
      const cancelar = () => terminar(null);

      // 1) ¿Qué vas a enviar?
      function pantallaElegir() {
        const p = pista.toLowerCase();
        const sugerido = /pasaport/.test(p) ? "pasaporte"
          : /c[eé]dula|\bid\b|identidad|licencia|residencia/.test(p) ? "cedula"
          : /carta|acta|estado de cuenta|constancia|certifica|declaraci|t[ií]tulo|contrato|factura|formulario/.test(p) ? "hoja" : null;
        const orden = ["cedula", "pasaporte", "hoja"].sort((a, b) => (b === sugerido) - (a === sugerido));
        raiz.className = "cam cam-clara";
        raiz.innerHTML = `
          <div class="cam-hoja">
            <div class="cam-cabeza"><h2>¿Qué vas a enviar?</h2><button type="button" class="cam-cerrar" data-cancelar aria-label="Cerrar">×</button></div>
            ${pista ? `<p class="cam-pista"></p>` : ""}
            <div class="cam-opciones">
              ${orden.map((k) => `<button type="button" class="cam-opcion" data-tipo="${k}">${ICONOS[k]}<span><b>${TIPOS[k].titulo}</b><small>${TIPOS[k].detalle}</small></span></button>`).join("")}
            </div>
            <button type="button" class="cam-opcion cam-opcion-archivo" data-archivo>${ICONOS.archivo}<span><b>Subir un archivo que ya tengo</b><small>PDF o foto de tu galería</small></span></button>
          </div>`;
        if (pista) raiz.querySelector(".cam-pista").textContent = `Te piden: ${pista}`;
        raiz.querySelector("[data-cancelar]").onclick = cancelar;
        raiz.querySelectorAll("[data-tipo]").forEach((b) => {
          b.onclick = () => { tipo = b.dataset.tipo; cara = 0; pantallaLimpiar(); };
        });
        raiz.querySelector("[data-archivo]").onclick = async () => {
          const f = await escogerArchivo("application/pdf,image/*", false);
          if (f) terminar([f]);
        };
      }

      // 2) Limpia la cámara (siempre: casi todo el mundo la tiene sucia).
      function pantallaLimpiar() {
        raiz.className = "cam cam-clara";
        raiz.innerHTML = `
          <div class="cam-hoja cam-limpiar">
            <div class="cam-cabeza">${fijo ? "<span></span>" : `<button type="button" class="cam-atras" data-atras aria-label="Atrás">‹</button>`}<button type="button" class="cam-cerrar" data-cancelar aria-label="Cerrar">×</button></div>
            <div class="cam-lente" aria-hidden="true"><span></span></div>
            <h2>Primero, limpia la cámara</h2>
            <p>Pásale tu camiseta o un paño al lente de atrás del celular. Casi siempre tiene grasa de los dedos y la foto sale borrosa.</p>
            <ul class="cam-consejos">
              <li>Pon el documento sobre una mesa, con buena luz.</li>
              <li>Sin flash, para que no brille.</li>
            </ul>
            <button type="button" class="boton-primario" data-listo>Ya la limpié</button>
            ${fijo ? `<button type="button" class="cam-enlace" data-archivo>Ya lo tengo en PDF o en la galería</button>` : ""}
          </div>`;
        raiz.querySelector("[data-cancelar]").onclick = cancelar;
        if (!fijo) raiz.querySelector("[data-atras]").onclick = pantallaElegir;
        else raiz.querySelector("[data-archivo]").onclick = async () => {
          const f = await escogerArchivo("application/pdf,image/*", false);
          if (f) terminar([f]);
        };
        raiz.querySelector("[data-listo]").onclick = pantallaCamara;
      }

      // 3) Cámara con marco.
      async function pantallaCamara() {
        const t = TIPOS[tipo];
        const c = t.caras[Math.min(cara, t.caras.length - 1)];
        raiz.className = "cam cam-oscura";
        raiz.innerHTML = `
          <video class="cam-video" playsinline muted autoplay></video>
          <div class="cam-marco" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <div class="cam-arriba">
            <button type="button" class="cam-cerrar" data-cancelar aria-label="Cerrar">×</button>
            <p class="cam-aviso"></p>
          </div>
          <div class="cam-abajo">
            ${c.saltar ? `<button type="button" class="cam-saltar" data-saltar></button>` : `<span></span>`}
            <button type="button" class="cam-disparar" data-disparar aria-label="Tomar foto" disabled></button>
            <span></span>
          </div>`;
        raiz.querySelector(".cam-aviso").textContent = c.aviso;
        if (c.saltar) {
          raiz.querySelector("[data-saltar]").textContent = c.saltar;
          raiz.querySelector("[data-saltar]").onclick = () => { apagarCamara(); terminar(listos.slice()); };
        }
        raiz.querySelector("[data-cancelar]").onclick = cancelar;
        const video = raiz.querySelector("video");
        const marco = raiz.querySelector(".cam-marco");
        const disparar = raiz.querySelector("[data-disparar]");

        const acomodarMarco = () => {
          const w = raiz.clientWidth;
          const h = raiz.clientHeight;
          let mw = w * 0.88;
          let mh = mw / t.forma;
          const maxH = h * 0.6;
          if (mh > maxH) { mh = maxH; mw = mh * t.forma; }
          Object.assign(marco.style, { width: `${mw}px`, height: `${mh}px`, left: `${(w - mw) / 2}px`, top: `${(h - mh) / 2 - h * 0.02}px` });
        };
        acomodarMarco();
        window.addEventListener("resize", acomodarMarco);
        const quitarResize = () => window.removeEventListener("resize", acomodarMarco);

        try {
          if (!flujo) {
            if (!navigator.mediaDevices?.getUserMedia) throw new Error("sin_camara");
            flujo = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
            });
          }
          if (!raiz.isConnected) { apagarCamara(); return; }
          video.srcObject = flujo;
          await video.play().catch(() => {});
          await new Promise((ok) => (video.videoWidth ? ok() : video.addEventListener("loadedmetadata", ok, { once: true })));
          disparar.disabled = false;
        } catch (e) {
          // Sin permiso o sin cámara: se usa la cámara normal del celular.
          console.warn("Cámara en la página no disponible:", e);
          quitarResize();
          apagarCamara();
          const f = await escogerArchivo("image/*", true);
          if (!f) return listos.length ? terminar(listos.slice()) : pantallaLimpiar();
          return revisarArchivo(f);
        }

        // Del marco en pantalla al pedazo del video (el video llena la pantalla recortado).
        const recorte = (maxLado) => {
          const W = raiz.clientWidth;
          const H = raiz.clientHeight;
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          const escala = Math.max(W / vw, H / vh);
          const ox = (W - vw * escala) / 2;
          const oy = (H - vh * escala) / 2;
          const r = marco.getBoundingClientRect();
          const raizR = raiz.getBoundingClientRect();
          const margen = 0.03;
          let sx = (r.left - raizR.left - ox) / escala;
          let sy = (r.top - raizR.top - oy) / escala;
          let sw = r.width / escala;
          let sh = r.height / escala;
          sx -= sw * margen; sy -= sh * margen; sw *= 1 + 2 * margen; sh *= 1 + 2 * margen;
          sx = Math.max(0, sx); sy = Math.max(0, sy);
          sw = Math.min(vw - sx, sw); sh = Math.min(vh - sy, sh);
          return lienzo(video, sx, sy, sw, sh, maxLado);
        };

        const turno = ++turnoCamara;
        const sigueAqui = () => turno === turnoCamara && raiz.contains(video);
        const tomar = () => {
          if (!sigueAqui()) return;
          turnoCamara++; // para la revisión en vivo
          const foto = recorte();
          quitarResize();
          raiz.classList.add("cam-flash");
          setTimeout(() => pantallaRevisar(foto), 180);
        };
        disparar.onclick = tomar;

        // En vivo: si el documento está bien puesto, el marco se pone verde y se toma sola.
        const aviso = raiz.querySelector(".cam-aviso");
        let seguidas = 0;
        let razonAntes = null;
        let razonSeguida = 0;
        const abierta = Date.now();
        const mirar = () => {
          if (!sigueAqui()) return;
          let bien = false;
          let repetida = false;
          let razon = null; // por qué todavía no se pone verde
          try {
            const muestra = recorte(640);
            repetida = !!(c.distinta && huellaFrente && mismoLado(miniatura(muestra), huellaFrente));
            const problema = revisarCalidad(muestra, tipo, true);
            bien = !repetida && !problema && ultimaRevision.bordesEnLos4;
            const doc = NOMBRE_CORTO[tipo] || "el documento";
            if (problema?.clave === "oscura") razon = "Falta luz. Busca un sitio más claro.";
            else if (problema?.clave === "reflejo") razon = "Hay un brillo encima. Inclínala un poquito.";
            else if (problema?.clave === "borrosa") razon = ultimaRevision.nitidez < 15 ? null : "Aguanta quieto… Si sigue borrosa, limpia la cámara.";
            else if (!bien) razon = `Pon las 4 esquinas de ${doc} dentro del marco.`;
          } catch (e) { console.warn(e); }
          seguidas = bien ? seguidas + 1 : 0;
          // La razón se muestra solo si se repite (sin parpadeos) y tras el primer segundo.
          razonSeguida = razon && razon === razonAntes ? razonSeguida + 1 : 0;
          razonAntes = razon;
          const mostrarRazon = !repetida && !bien && razon && razonSeguida >= 1 && Date.now() - abierta > 1200;
          marco.classList.toggle("cam-listo", seguidas > 0);
          aviso.textContent = repetida ? "Esa es la parte de alante. Voltéala." : seguidas > 0 ? "¡Quieto! Tomando la foto…" : mostrarRazon ? razon : c.aviso;
          aviso.classList.toggle("cam-aviso-listo", seguidas > 0);
          aviso.classList.toggle("cam-aviso-error", repetida);
          aviso.classList.toggle("cam-aviso-razon", !!mostrarRazon);
          if (seguidas >= TOMAS_SEGUIDAS) return tomar();
          setTimeout(mirar, 250);
        };
        setTimeout(mirar, 700);
      }

      // Foto que vino de la cámara normal del celular (sin marco): se revisa entera.
      async function revisarArchivo(f) {
        try {
          const bmp = await createImageBitmap(f, { imageOrientation: "from-image" });
          const foto = lienzo(bmp, 0, 0, bmp.width, bmp.height);
          bmp.close?.();
          pantallaRevisar(foto, false);
        } catch {
          // No se pudo leer (por ejemplo HEIC en un navegador que no lo abre): se acepta tal cual.
          aceptar(f);
        }
      }

      // 4) ¿Se ve bien?
      async function pantallaRevisar(foto, conMarco = true) {
        const caraActual = TIPOS[tipo].caras[Math.min(cara, TIPOS[tipo].caras.length - 1)];
        const huella = miniatura(foto);
        const problema = caraActual.distinta && huellaFrente && mismoLado(huella, huellaFrente)
          ? { clave: "mismo_lado", texto: "Esa es la parte de alante otra vez. Voltea la cédula y repítela." }
          : revisarCalidad(foto, tipo, conMarco);
        const blob = await aJpeg(foto);
        const url = URL.createObjectURL(blob);
        raiz.className = "cam cam-oscura cam-revisar";
        raiz.innerHTML = `
          <div class="cam-arriba"><button type="button" class="cam-cerrar" data-cancelar aria-label="Cerrar">×</button></div>
          <div class="cam-foto"><img alt="Tu foto" /></div>
          <div class="cam-veredicto">
            ${problema ? `<p class="cam-problema"></p>` : `<p class="cam-pregunta">${conMarco ? "¿Se ven las 4 esquinas y se lee todo?" : "¿Se lee todo bien?"}</p>`}
            <button type="button" class="boton-primario" data-primero></button>
            <button type="button" class="cam-segundo" data-segundo></button>
          </div>`;
        raiz.querySelector("img").src = url;
        if (problema) raiz.querySelector(".cam-problema").textContent = problema.texto;
        const primero = raiz.querySelector("[data-primero]");
        const segundo = raiz.querySelector("[data-segundo]");
        const repetir = () => { URL.revokeObjectURL(url); pantallaCamara(); };
        const usar = () => {
          URL.revokeObjectURL(url);
          if (cara === 0) huellaFrente = huella;
          const nombre = `${TIPOS[tipo].caras[Math.min(cara, TIPOS[tipo].caras.length - 1)].archivo}${TIPOS[tipo].paginas && cara > 0 ? ` (página ${cara + 1})` : ""}.jpg`;
          aceptar(new File([blob], nombre, { type: "image/jpeg" }));
        };
        if (problema?.clave === "mismo_lado") {
          // El frente otra vez no se acepta como "atrás".
          primero.textContent = "Repetir la foto";
          primero.onclick = repetir;
          segundo.textContent = caraActual.saltar || "Cancelar";
          segundo.onclick = () => { URL.revokeObjectURL(url); terminar(listos.slice()); };
        } else if (problema) {
          primero.textContent = "Repetir la foto";
          primero.onclick = repetir;
          segundo.textContent = "Enviarla así";
          segundo.onclick = usar;
        } else {
          primero.textContent = "Sí, se ve bien";
          primero.onclick = usar;
          segundo.textContent = "Repetir";
          segundo.onclick = repetir;
        }
        raiz.querySelector("[data-cancelar]").onclick = () => { URL.revokeObjectURL(url); cancelar(); };
      }

      // Después de cada foto buena: la cara siguiente, otra página o terminar.
      function aceptar(archivo) {
        listos.push(archivo);
        const t = TIPOS[tipo];
        cara++;
        if (cara < t.caras.length) return pantallaCamara();
        if (t.paginas && listos.length < 15) return pantallaOtraPagina();
        terminar(listos.slice());
      }

      function pantallaOtraPagina() {
        apagarCamara();
        raiz.className = "cam cam-clara";
        raiz.innerHTML = `
          <div class="cam-hoja cam-limpiar">
            <div class="cam-cabeza"><span></span><button type="button" class="cam-cerrar" data-cancelar aria-label="Cerrar">×</button></div>
            <h2>¿El documento tiene otra página?</h2>
            <p>${listos.length === 1 ? "Llevas 1 página." : `Llevas ${listos.length} páginas.`}</p>
            <button type="button" class="boton-primario" data-otra>Sí, tomar la siguiente</button>
            <button type="button" class="boton-secundario" data-fin>No, enviar</button>
          </div>`;
        raiz.querySelector("[data-cancelar]").onclick = cancelar;
        raiz.querySelector("[data-otra]").onclick = pantallaCamara;
        raiz.querySelector("[data-fin]").onclick = () => terminar(listos.slice());
      }

      if (fijo) pantallaLimpiar();
      else pantallaElegir();
    });
  }

  // Abre el selector de archivos (o la cámara normal con captura=true).
  function escogerArchivo(accept, captura) {
    return new Promise((ok) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = accept;
      if (captura) input.setAttribute("capture", "environment");
      input.hidden = true;
      let listo = false;
      const fin = (v) => { if (!listo) { listo = true; input.remove(); ok(v); } };
      input.onchange = () => fin(input.files?.[0] || null);
      input.addEventListener("cancel", () => fin(null));
      document.body.appendChild(input);
      input.click();
    });
  }

  window.enviarDocumentoGuiado = enviarDocumentoGuiado;
  // Dibujito del tipo de documento para la tarjeta del pedido ("archivo" si no tiene tipo).
  window.iconoDocumento = (tipo) => ICONOS[Object.hasOwn(TIPOS, tipo) ? tipo : "archivo"];
  window.revisarCalidadFoto = revisarCalidad; // para probarlo
})();
