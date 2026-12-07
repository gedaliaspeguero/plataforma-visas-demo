// recibo.js — el recibo de un pago (recibo.html?r=<enlace secreto>).
//
// No es comprobante fiscal: los precios llevan el ITBIS incluido. Quien
// necesita factura fiscal la pide aquí con su RNC; a la contable le llega un
// aviso y en 1 día hábil el cliente la recibe por correo (y la baja de aquí).

const contenido = document.getElementById("rec-contenido");
const TOKEN = new URLSearchParams(location.search).get("r") || "";
const EMPRESA_RNC = "1-32-57433-8";

const TIPOS_FISCALES = {
  credito_fiscal: "Crédito fiscal",
  consumo: "Consumo",
  gubernamental: "Gubernamental",
  especial: "Régimen especial",
};
// "orientacion" es como la web guarda la consulta: el recibo dice "Consulta".
const SERVICIOS = { orientacion: "Consulta", consulta: "Consulta", proceso: "Proceso completo" };

function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function dinero(monto, moneda) {
  const n = Number(monto || 0).toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${moneda === "USD" ? "US$" : "RD$"} ${n}`;
}

function fechaCorta(iso) {
  return new Intl.DateTimeFormat("es-DO", { timeZone: "America/Santo_Domingo", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
}

async function rpc(nombre, parametros) {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(parametros),
    });
    return await r.json();
  } catch (e) {
    return { error: "sin_conexion" };
  }
}

async function funcion(cuerpo) {
  try {
    const r = await fetch(`${SUPABASE_FUNCTIONS_URL}/visas-facturacion`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    return await r.json();
  } catch (e) {
    return { error: "sin_conexion" };
  }
}

function pantallaError() {
  contenido.innerHTML = `
    <div class="rec-fiscal">
      <h2>No encontramos este recibo</h2>
      <p>Revisa que el enlace esté completo. Si sigue sin abrir, pídele a tu asesora que te lo reenvíe.</p>
    </div>`;
}

function hojaDelRecibo(r) {
  const servicio = SERVICIOS[r.servicio] || "Servicio";
  const completo = r.total != null && Number(r.pagado) >= Number(r.total);
  const concepto = r.servicio === "proceso" && !completo ? `Abono al ${servicio.toLowerCase()}` : `Pago de ${servicio.toLowerCase()}`;
  const tramite = [r.tramite, r.pais].filter(Boolean).join(" · ");
  const comoPago = [r.banco ? `Transferencia · ${r.banco}` : "", r.referencia ? `ref. ${r.referencia}` : ""].filter(Boolean).join(" · ");
  const falta = r.total != null ? Math.max(0, Number(r.total) - Number(r.pagado)) : 0;
  return `
    <article class="rec-hoja">
      <div class="rec-cab">
        <div class="rec-marca">
          <img src="assets/logo-correo.png" alt="Tu Viaje Legal 360" width="440" height="397" />
          <div class="rec-gris">RNC ${EMPRESA_RNC}<br>Santo Domingo, RD<br>tuviajelegal.com</div>
        </div>
        <div class="rec-der">
          <div class="rec-titulo">Recibo de pago</div>
          <div>N.º <b>${escapar(r.numero)}</b></div>
          <div class="rec-gris">Fecha: ${fechaCorta(r.fecha)}</div>
          ${Number(r.pago_n) > 1 ? `<div class="rec-gris">Pago ${Number(r.pago_n)}</div>` : ""}
        </div>
      </div>
      <div class="rec-dos">
        <div><div class="rec-et">Cliente</div><b>${escapar(r.cliente)}</b></div>
        ${r.expediente ? `<div><div class="rec-et">Expediente</div><b>${escapar(r.expediente)}</b></div>` : ""}
      </div>
      <table class="rec-lineas">
        <tr><th>Concepto</th><th class="rec-r">Monto</th></tr>
        <tr><td>${escapar(concepto)}${tramite ? `<small>${escapar(tramite)}</small>` : ""}${comoPago ? `<small>${escapar(comoPago)}</small>` : ""}</td>
            <td class="rec-r">${dinero(r.monto, r.moneda)}</td></tr>
      </table>
      <table class="rec-tot">
        <tr class="rec-grande"><td>Recibido</td><td class="rec-r">${dinero(r.monto, r.moneda)}</td></tr>
        <tr><td></td><td class="rec-r rec-gris" style="font-size:12px;">ITBIS incluido</td></tr>
        ${r.total != null && Number(r.pago_n) > 1 || falta > 0 ? `
          <tr><td class="rec-gris">Precio del servicio</td><td class="rec-r">${dinero(r.total, r.moneda)}</td></tr>
          <tr><td class="rec-gris">Pagado hasta hoy</td><td class="rec-r">${dinero(r.pagado, r.moneda)}</td></tr>
          <tr><td class="${falta > 0 ? "rec-rojo" : ""}"><b>${falta > 0 ? "Balance pendiente" : "Pagado completo"}</b></td>
              <td class="rec-r ${falta > 0 ? "rec-rojo" : ""}"><b>${dinero(falta, r.moneda)}</b></td></tr>` : ""}
      </table>
      <p class="rec-nota">${r.servicio === "proceso" ? `<span id="rec-tarifa">Los honorarios no incluyen la tarifa consular de la embajada. Esa la pagas tú directamente cuando programes tu cita consular, y la embajada puede cambiarla.</span><br>` : ""}Este recibo confirma tu pago. No es un comprobante fiscal.<br>Gracias por confiar en nosotros.</p>
    </article>`;
}

function bloqueFiscal(r) {
  const f = r.fiscal;
  if (f && f.estado === "emitida") {
    return `
      <section class="rec-fiscal">
        <div class="rec-estado">
          <div class="rec-estado-icono listo" aria-hidden="true">✓</div>
          <div>
            <h2>Tu factura fiscal está lista</h2>
            <p>${escapar(TIPOS_FISCALES[f.tipo] || "")}. También te la enviamos a ${escapar(f.email)}.</p>
          </div>
        </div>
        <button class="boton-primario" type="button" id="rec-descargar">Descargar factura</button>
        <p class="rec-error" id="rec-error" hidden></p>
      </section>`;
  }
  if (f && f.estado === "pendiente") {
    return `
      <section class="rec-fiscal">
        <div class="rec-estado">
          <div class="rec-estado-icono" aria-hidden="true">…</div>
          <div>
            <h2>Estamos haciendo tu factura</h2>
            <p>${escapar(TIPOS_FISCALES[f.tipo] || "")}. Te llega a <b>${escapar(f.email)}</b> en 1 día hábil.</p>
          </div>
        </div>
      </section>`;
  }
  return `
    <section class="rec-fiscal" id="rec-fiscal">
      <h2>¿Necesitas factura fiscal?</h2>
      <p>Pídela aquí y te llega a tu correo en 1 día hábil.</p>
      <button class="boton-primario" type="button" id="rec-pedir">Solicitar factura fiscal</button>
    </section>`;
}

function formularioFiscal(r) {
  const caja = document.getElementById("rec-fiscal");
  caja.innerHTML = `
    <h2>Factura fiscal</h2>
    <p>Te llega a tu correo en 1 día hábil.</p>
    <form id="rec-form" novalidate>
      <label class="campo-formulario"><span>Tipo de factura</span>
        <select id="rec-tipo">
          ${Object.entries(TIPOS_FISCALES).map(([v, t]) => `<option value="${v}"${v === "credito_fiscal" ? " selected" : ""}>${t}</option>`).join("")}
        </select></label>
      <label class="campo-formulario" id="rec-rnc-campo"><span>RNC o cédula</span>
        <input id="rec-rnc" inputmode="numeric" autocomplete="off" placeholder="1-31-12345-6" maxlength="15" /></label>
      <label class="campo-formulario"><span id="rec-razon-et">Nombre de la empresa</span>
        <input id="rec-razon" autocomplete="organization" maxlength="150" placeholder="Empresa SRL" /></label>
      <label class="campo-formulario"><span>Correo donde la recibes</span>
        <input id="rec-email" type="email" inputmode="email" autocomplete="email" maxlength="200" placeholder="nombre@correo.com" value="${escapar(r.email || "")}" /></label>
      <label class="rec-casilla"><input type="checkbox" id="rec-proximos" checked /> <span>Usar estos datos en mis próximos pagos</span></label>
      <p class="rec-error" id="rec-error" role="alert" hidden></p>
      <button class="boton-primario" type="submit" id="rec-enviar">Pedir mi factura</button>
    </form>`;

  const tipo = document.getElementById("rec-tipo");
  const ajustar = () => {
    const consumo = tipo.value === "consumo";
    document.querySelector("#rec-rnc-campo span").textContent = consumo ? "RNC o cédula (opcional)" : "RNC o cédula";
    document.getElementById("rec-razon-et").textContent = consumo ? "Nombre completo" : "Nombre de la empresa o institución";
    document.getElementById("rec-razon").placeholder = consumo ? r.cliente || "" : "Empresa SRL";
  };
  tipo.onchange = ajustar;
  ajustar();
  document.getElementById("rec-rnc").focus();

  document.getElementById("rec-form").onsubmit = async (evento) => {
    evento.preventDefault();
    const error = document.getElementById("rec-error");
    const boton = document.getElementById("rec-enviar");
    const avisar = (texto) => { error.textContent = texto; error.hidden = false; };
    error.hidden = true;
    const rnc = document.getElementById("rec-rnc").value.replace(/\D/g, "");
    const razon = document.getElementById("rec-razon").value.trim();
    const correo = document.getElementById("rec-email").value.trim();
    if (tipo.value !== "consumo" || rnc) {
      if (rnc.length !== 9 && rnc.length !== 11) return avisar("El RNC lleva 9 números y la cédula 11. Revísalo.");
    }
    if (razon.length < 2) return avisar(tipo.value === "consumo" ? "Escribe tu nombre completo." : "Escribe el nombre de la empresa o institución.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) return avisar("Revisa el correo.");

    boton.disabled = true;
    boton.textContent = "Enviando…";
    const resultado = await rpc("visas_recibo_pedir_fiscal", {
      p_token: TOKEN, p_tipo: tipo.value, p_rnc: rnc, p_razon: razon, p_email: correo,
      p_proximos: document.getElementById("rec-proximos").checked,
    });
    if (!resultado?.ok) {
      boton.disabled = false;
      boton.textContent = "Pedir mi factura";
      const errores = {
        rnc_invalido: "El RNC lleva 9 números y la cédula 11. Revísalo.",
        correo_invalido: "Revisa el correo.",
        falta_nombre: "Escribe el nombre.",
        ya_emitida: "Esta factura ya se hizo. Recarga la página para descargarla.",
      };
      return avisar(errores[resultado?.error] || "No se pudo enviar. Revisa tu conexión e inténtalo otra vez.");
    }
    // El aviso a la contable no frena al cliente: si falla, se reintenta luego.
    funcion({ accion: "avisar_contable", token: TOKEN });
    cargar();
  };
}

async function descargar(boton) {
  const error = document.getElementById("rec-error");
  boton.disabled = true;
  const r = await funcion({ accion: "descargar", token: TOKEN });
  boton.disabled = false;
  if (r?.ok && r.url) {
    window.location.href = r.url;
    return;
  }
  error.textContent = "No pudimos abrir la factura ahora. Inténtalo en un momento.";
  error.hidden = false;
}

async function cargar() {
  if (!/^[0-9a-f]{64}$/.test(TOKEN)) return pantallaError();
  const r = await rpc("visas_recibo", { p_token: TOKEN });
  if (!r?.ok) return pantallaError();
  document.title = `Recibo ${r.numero} | Tu Viaje Legal 360`;
  contenido.innerHTML = `
    ${hojaDelRecibo(r)}
    <div class="rec-acciones">
      <button class="boton-secundario" type="button" id="rec-guardar">Guardar o imprimir</button>
    </div>
    ${bloqueFiscal(r)}`;
  document.getElementById("rec-guardar").onclick = () => window.print();
  pintarTarifaConsular(document.getElementById("rec-tarifa"), r.tarifa_consular);
  document.getElementById("rec-pedir")?.addEventListener("click", () => formularioFiscal(r));
  const botonDescargar = document.getElementById("rec-descargar");
  if (botonDescargar) botonDescargar.onclick = () => descargar(botonDescargar);
}

cargar();
