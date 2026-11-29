const traduccionesFrases: Record<string, string> = {
  "new appointment created": "Se ha creado una nueva cita",
  "appointment created": "Cita creada",
  "appointment updated": "Cita actualizada",
  "appointment cancelled": "Cita cancelada",
  "appointment canceled": "Cita cancelada",
  "appointment deleted": "Cita eliminada",
  "appointment confirmed": "Cita confirmada",
  "appointment reminder": "Recordatorio de cita",
  "appointment rescheduled": "Cita reprogramada",
  "new appointment": "Nueva cita",
  "patient created": "Paciente registrado",
  "patient updated": "Paciente actualizado",
  "doctor created": "Médico registrado",
  "doctor updated": "Médico actualizado",
  "contract created": "Contrato creado",
  "contract updated": "Contrato actualizado",
  "payment received": "Pago recibido",
  "payment completed": "Pago completado",
  "payment pending": "Pago pendiente",
  "prescription created": "Receta creada",
  "prescription updated": "Receta actualizada",
  "system notification": "Notificación del sistema",
  "new notification": "Nueva notificación",
};

const traduccionesPalabras: Record<string, string> = {
  appointment: "cita",
  appointments: "citas",
  patient: "paciente",
  patients: "pacientes",
  doctor: "médico",
  doctors: "médicos",
  physician: "médico",
  physicians: "médicos",
  transfer: "transferencia",
  transferred: "transferido",
  transfered: "transferido",
  transferring: "transfiriendo",
  created: "creado",
  create: "crear",
  updated: "actualizado",
  update: "actualizar",
  cancelled: "cancelado",
  canceled: "cancelado",
  cancel: "cancelar",
  deleted: "eliminado",
  delete: "eliminar",
  confirmed: "confirmado",
  confirm: "confirmar",
  completed: "completado",
  complete: "completar",
  rescheduled: "reprogramado",
  scheduled: "programado",
  reminder: "recordatorio",
  urgent: "urgente",
  information: "información",
  informative: "informativo",
  success: "correcto",
  successful: "correctamente",
  successfully: "correctamente",
  error: "error",
  warning: "advertencia",
  contract: "contrato",
  contracts: "contratos",
  payment: "pago",
  payments: "pagos",
  received: "recibido",
  pending: "pendiente",
  prescription: "receta",
  prescriptions: "recetas",
  welcome: "bienvenido",
  system: "sistema",
  notification: "notificación",
  notifications: "notificaciones",
  new: "nuevo",
  user: "usuario",
  users: "usuarios",
  consultation: "consulta",
  consultations: "consultas",
  assigned: "asignado",
  approved: "aprobado",
  rejected: "rechazado",
  expired: "vencido",
  available: "disponible",
  unavailable: "no disponible",
};

const escaparRegex = (texto: string) =>
  texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const aplicarMayusculas = (original: string, traduccion: string) => {
  if (original === original.toUpperCase()) return traduccion.toUpperCase();
  if (/^[A-ZÁÉÍÓÚÑ]/.test(original)) {
    return traduccion.charAt(0).toUpperCase() + traduccion.slice(1);
  }
  return traduccion;
};

export function traducirNotificacion(texto: string | null): string {
  if (!texto) return "";

  let resultado = texto.replace(/_/g, " ").trim();

  Object.entries(traduccionesFrases)
    .sort(([fraseA], [fraseB]) => fraseB.length - fraseA.length)
    .forEach(([frase, traduccion]) => {
      const patron = frase
        .split(/\s+/)
        .map(escaparRegex)
        .join("\\s+");
      resultado = resultado.replace(
        new RegExp(`\\b${patron}\\b`, "gi"),
        (coincidencia) => aplicarMayusculas(coincidencia, traduccion),
      );
    });

  Object.entries(traduccionesPalabras)
    .sort(([palabraA], [palabraB]) => palabraB.length - palabraA.length)
    .forEach(([palabra, traduccion]) => {
      resultado = resultado.replace(
        new RegExp(`\\b${escaparRegex(palabra)}\\b`, "gi"),
        (coincidencia) => aplicarMayusculas(coincidencia, traduccion),
      );
    });

  return resultado;
}
