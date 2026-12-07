// tarifa.js — la tarifa consular, informativa (decisión 7 dic 2026).
//
// No se cobra aquí: el cliente la paga directo a la embajada, en pesos a la
// tasa del momento. Nicolle guarda el monto en su moneda (US$185, CAD$185) en
// la pestaña Precios; esta página la convierte a pesos con el cambio del día
// (open.er-api.com, gratis) y dice que es aproximada, porque la embajada usa
// su propia tasa consular.

const SIMBOLOS_TARIFA = { USD: "US$", CAD: "CAD$", EUR: "€", DOP: "RD$" };

async function cambioAPesos(moneda) {
  if (moneda === "DOP") return 1;
  const clave = `tvl-cambio-${moneda}`;
  try {
    const guardado = JSON.parse(sessionStorage.getItem(clave) || "null");
    if (guardado && Date.now() - guardado.t < 6 * 3600e3) return guardado.v;
  } catch (e) { /* sin memoria del navegador */ }
  try {
    const r = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(moneda)}`);
    const valor = Number((await r.json())?.rates?.DOP);
    if (valor > 0) {
      try { sessionStorage.setItem(clave, JSON.stringify({ t: Date.now(), v: valor })); } catch (e) { /* igual sirve */ }
      return valor;
    }
  } catch (e) { /* sin conexión al servicio: se muestra solo el monto en su moneda */ }
  return null;
}

// Escribe la nota en `elemento`. `tarifa` = { monto, moneda } o null.
async function pintarTarifaConsular(elemento, tarifa) {
  if (!elemento || !tarifa || !(Number(tarifa.monto) > 0)) return;
  const base = `${SIMBOLOS_TARIFA[tarifa.moneda] || ""}${Number(tarifa.monto).toLocaleString("es-DO")}`;
  const cola = "No está incluida en los honorarios: la pagas tú directamente a la embajada cuando tu asesora te avise.";
  elemento.textContent = `Tarifa consular: ${base}, en pesos a la tasa del momento. ${cola}`;
  const cambio = await cambioAPesos(tarifa.moneda);
  if (!cambio) return;
  const pesos = Math.round((Number(tarifa.monto) * cambio) / 100) * 100;
  elemento.textContent = `Tarifa consular: ${base} (≈ RD$${pesos.toLocaleString("es-DO")} al cambio de hoy). ${cola} El monto exacto en pesos te lo da el banco el día del pago.`;
}
