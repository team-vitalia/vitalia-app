export function normalizarNumeroDecimal(valor: string) {
  const normalizado = valor.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const [entero, ...decimales] = normalizado.split(".");
  if (!decimales.length) return entero;
  return `${entero || "0"}.${decimales.join("")}`;
}

export function soloDigitos(valor: string) {
  return valor.replace(/\D/g, "");
}

export function formatearPresion(valor: string) {
  const indiceDiagonal = valor.indexOf("/");

  if (indiceDiagonal >= 0) {
    const sistolica = soloDigitos(valor.slice(0, indiceDiagonal)).slice(0, 3);
    const diastolica = soloDigitos(valor.slice(indiceDiagonal + 1)).slice(0, 3);
    return `${sistolica}/${diastolica}`;
  }

  const digitos = soloDigitos(valor).slice(0, 6);
  return digitos.length > 3
    ? `${digitos.slice(0, 3)}/${digitos.slice(3)}`
    : digitos;
}
