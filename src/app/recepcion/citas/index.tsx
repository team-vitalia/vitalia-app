import { FontAwesome } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import SelectorFecha from "../../../components/SelectorFecha";
import SelectorHora from "../../../components/SelectorHora";
import { useAppAlert } from "../../../context/AppAlertContext";
import { useAuth } from "../../../context/AuthContext";
import { useGoogleCalendar } from "../../../context/CalendarContext";
import { useNotifications } from "../../../context/NotificationsContext";
import api from "../../../services/api";
import {
  Cola,
  listarColas,
  registrarLlegada,
} from "../../../services/colasService";
import { useTheme, type Theme } from "../../../theme/theme";
import { sombra } from "../../../utils/sombra";

interface Cita {
  id_PK: number;
  paciente_id_FK: number | null;
  doctor_id_FK: number | null;
  fecha: string | null;
  hora_inicio: string | null;
  hora_fin: string | null;
  estado: string | null;
  motivo: string | null;
  notas: string | null;
  creado_por: number | null;
  google_event_id?: string | null;
  sala_id_FK?: number | null;
  sala_nombre?: string | null;
  requiere_equipo?: boolean;
  equipo_id_FK?: number | null;
  equipo_nombre?: string | null;
  accion_equipo?: string | null;
  no_realizada?: boolean;
}

interface Paciente {
  id_PK: number;
  nombre: string;
  apellido: string;
}

interface Doctor {
  id_PK: number;
  nombre: string;
  especialidad?: string;
}

type FiltroTemporal = "todas" | "hoy" | "semana" | "fecha";

type DialogAction = {
  label: string;
  onPress?: () => void;
  variant?: "cancel" | "destructive";
};

const fechaLocalISO = (fecha: Date) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;

export default function CitasScreen() {
  const c = useTheme();
  const { styles, ex2 } = useMemo(() => createStyles(c), [c]);
  const { width: screenWidth } = useWindowDimensions();
  const isCompact = screenWidth < 520;
  const showAlert = useAppAlert();
  const { token, usuario, cargando: cargandoAuth } = useAuth();
  const rolId = usuario?.rol_id ?? usuario?.rol_id_FK;
  const { messages } = useNotifications();
  const {
    isCalendarConnected,
    cargando: cargandoCalendar,
    conectarGoogle,
    desconectarGoogle,
  } = useGoogleCalendar();

  const [citas, setCitas] = useState<Cita[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [doctores, setDoctores] = useState<Doctor[]>([]);
  const [colas, setColas] = useState<Cola[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const [busqueda, setBusqueda] = useState("");
  const [filtroTiempo, setFiltroTiempo] = useState<FiltroTemporal>("todas");
  const [fechaFiltro, setFechaFiltro] = useState("");
  const [disparandoRecordatorios, setDisparandoRecordatorios] = useState(false);

  const [modalLlegada, setModalLlegada] = useState(false);
  const [citaSeleccionada, setCitaSeleccionada] = useState<Cita | null>(null);
  const [prioridad, setPrioridad] = useState<"normal" | "urgente">("normal");
  const [registrando, setRegistrando] = useState(false);

  const [modalReprogramar, setModalReprogramar] = useState(false);
  const [citaAReprogramar, setCitaAReprogramar] = useState<Cita | null>(null);
  const [nuevaFecha, setNuevaFecha] = useState("");
  const [nuevaHoraInicio, setNuevaHoraInicio] = useState("");
  const [nuevaHoraFin, setNuevaHoraFin] = useState("");
  const [nuevoMotivo, setNuevoMotivo] = useState("");
  const [nuevasNotas, setNuevasNotas] = useState("");
  const [reprogramando, setReprogramando] = useState(false);

  const [modalEliminar, setModalEliminar] = useState(false);
  const [citaAEliminar, setCitaAEliminar] = useState<Cita | null>(null);
  const [eliminando, setEliminando] = useState(false);

  const showDialog = (
    title: string,
    message: string,
    variant: "success" | "error" | "warning" | "info" = "info",
    actions?: DialogAction[]
  ) =>
    showAlert(
      title,
      message,
      actions?.map((action) => ({
        text: action.label,
        onPress: action.onPress,
        style: action.variant === "cancel" ? "cancel" : action.variant === "destructive" ? "destructive" : "default",
      })),
      variant
    );
  
  const marcarNoAsistio = (cita: Cita) => {
    const ejecutar = async () => {
      try {
        await api.patch(
          `/api/citas/${cita.id_PK}/estado`,
          { estado: "no_asistio" },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        await cargarDatos();
      } catch (e: any) {
        const msg = e?.response?.data?.detail || "No se pudo actualizar la cita.";
        showDialog("No se pudo actualizar", String(msg), "error");
      }
    };
    const texto = `¿Marcar la cita #${cita.id_PK} como «no asistió»?`;
    showDialog("Confirmar inasistencia", texto, "warning", [
      { label: "Cancelar", variant: "cancel" },
      { label: "Sí, marcar", onPress: ejecutar, variant: "destructive" },
    ]);
  };

  const cargarDatos = async () => {
    if (!token) return;

    try {
      setCargando(true);
      setError("");

      const [
        respuestaCitas,
        respuestaPacientes,
        respuestaDoctores,
        respuestaColas,
      ] = await Promise.all([
        api.get<Cita[]>("/api/citas/", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        api.get<Paciente[]>("/api/pacientes/", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        api.get<Doctor[]>("/api/doctores/", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        listarColas(token),
      ]);

      setCitas(respuestaCitas.data);
      setPacientes(respuestaPacientes.data);
      setDoctores(respuestaDoctores.data);
      setColas(respuestaColas);
    } catch (err: any) {
      setError(
        err?.response?.data?.detail || "No se pudieron cargar los datos de las citas."
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (token) {
      cargarDatos();
    }
  }, [token]);

  useEffect(() => {
    if (messages.length > 0) {
      cargarDatos();
    }
  }, [messages.length]);

  
  const obtenerColaDeCita = (citaId: number): Cola | undefined => {
    return colas.find((cola) => cola.cita_id_FK === citaId);
  };

  
  const obtenerNombrePaciente = (pacienteId: number | null): string => {
    if (!pacienteId) return "—";
    const paciente = pacientes.find((p) => p.id_PK === pacienteId);
    if (!paciente) return `Paciente #${pacienteId}`;
    return `${paciente.nombre} ${paciente.apellido}`;
  };

  
  const obtenerNombreDoctor = (doctorId: number | null): string => {
    if (!doctorId) return "—";
    const doctor = doctores.find((d) => d.id_PK === doctorId);
    if (!doctor) return `Doctor #${doctorId}`;
    return doctor.nombre;
  };

  
  const obtenerFechaHoy = (): string => {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, "0");
    const dia = String(hoy.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
  };

  
  const obtenerFechaLimite = (dias: number): string => {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + dias);
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
  };

  
  const citasFiltradas = useMemo(() => {
    let resultado = [...citas];

    if (busqueda.trim()) {
      const termino = busqueda.trim().toLowerCase();
      resultado = resultado.filter((cita) => {
        const idMatch = cita.id_PK.toString().includes(termino);
        const pacienteMatch = obtenerNombrePaciente(cita.paciente_id_FK)
          .toLowerCase()
          .includes(termino);
        const doctorMatch = obtenerNombreDoctor(cita.doctor_id_FK)
          .toLowerCase()
          .includes(termino);
        return idMatch || pacienteMatch || doctorMatch;
      });
    }

    const hoyStr = obtenerFechaHoy();

    if (filtroTiempo === "hoy") {
      resultado = resultado.filter((cita) => cita.fecha === hoyStr);
    } else if (filtroTiempo === "semana") {
      const limiteStr = obtenerFechaLimite(7);
      resultado = resultado.filter((cita) => {
        if (!cita.fecha) return false;
        return cita.fecha >= hoyStr && cita.fecha <= limiteStr;
      });
    } else if (filtroTiempo === "fecha" && fechaFiltro) {
      resultado = resultado.filter((cita) => cita.fecha === fechaFiltro);
    }

    return resultado.sort((a, b) => {
      const fechaA = a.fecha || "9999-99-99";
      const fechaB = b.fecha || "9999-99-99";
      if (fechaA !== fechaB) {
        return fechaA.localeCompare(fechaB);
      }
      const horaA = a.hora_inicio || "00:00";
      const horaB = b.hora_inicio || "00:00";
      return horaA.localeCompare(horaB);
    });
  }, [citas, busqueda, filtroTiempo, fechaFiltro, pacientes, doctores]);

  
  const dispararRecordatorios = async () => {
    if (!token) return;

    try {
      setDisparandoRecordatorios(true);
      const res = await api.post("/api/citas/disparar-recordatorios", {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      showDialog(
        "Recordatorios Verificados",
        res.data?.mensaje || "Se verificaron las citas próximas para enviar avisos.",
        "success"
      );
    } catch (err: any) {
      showDialog(
        "Error en Recordatorios",
        err?.response?.data?.detail || "No se pudo disparar la verificación de recordatorios.",
        "error"
      );
    } finally {
      setDisparandoRecordatorios(false);
    }
  };

  
  const abrirModalLlegada = (cita: Cita) => {
    const colaExistente = obtenerColaDeCita(cita.id_PK);

    if (colaExistente) {
      showDialog(
        "Cita ya registrada",
        `Turno: ${colaExistente.numero_cola}\nEstado: ${colaExistente.estado?.toUpperCase()}\nPrioridad: ${colaExistente.prioridad}`,
        "info"
      );
      return;
    }

    setCitaSeleccionada(cita);
    setPrioridad("normal");
    setModalLlegada(true);
  };

  
  const confirmarLlegada = async () => {
    if (!citaSeleccionada) return;

    if (!token) {
      showDialog("Sesión no disponible", "No hay sesión activa.", "error");
      return;
    }

    try {
      setRegistrando(true);
      const cola = await registrarLlegada(
        citaSeleccionada.id_PK,
        token,
        prioridad
      );

      setModalLlegada(false);
      const citaActual = citaSeleccionada;
      setCitaSeleccionada(null);
      await cargarDatos();

      showDialog(
        "Llegada registrada",
        `Cita #${citaActual.id_PK}\nTurno asignado: ${cola.numero_cola}\nPrioridad: ${cola.prioridad}`,
        "success"
      );
    } catch (err: any) {
      const detalle = err?.response?.data?.detail || "";
      const status = err?.response?.status;

      if (status === 400 && detalle.includes("ya tiene un turno")) {
        showDialog(
          "Cita ya registrada",
          "Esta cita ya cuenta con un turno registrado el día de hoy.",
          "warning"
        );
      } else {
        showDialog(
          "Error al registrar llegada",
          detalle || "No se pudo registrar la llegada del paciente.",
          "error"
        );
      }
    } finally {
      setRegistrando(false);
    }
  };

  
  const abrirModalReprogramar = (cita: Cita) => {
    setCitaAReprogramar(cita);
    setNuevaFecha(cita.fecha || "");
    setNuevaHoraInicio(cita.hora_inicio ? cita.hora_inicio.slice(0, 5) : "");
    setNuevaHoraFin(cita.hora_fin ? cita.hora_fin.slice(0, 5) : "");
    setNuevoMotivo(cita.motivo || "");
    setNuevasNotas(cita.notas || "");
    setModalReprogramar(true);
  };

  
  const confirmarReprogramacion = async () => {
    if (!token || !citaAReprogramar) return;

    const patronHora = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (!nuevaFecha.trim()) {
      showDialog("Falta información", "Selecciona una nueva fecha.", "warning");
      return;
    }

    if (nuevaFecha.trim() < fechaLocalISO(new Date())) {
      showDialog("Fecha inválida", "La fecha de reprogramación no puede ser anterior al día de hoy.", "warning");
      return;
    }

    if (!nuevaHoraInicio.trim()) {
      showDialog("Falta información", "Ingresa la hora de inicio.", "warning");
      return;
    }

    if (!patronHora.test(nuevaHoraInicio.trim())) {
      showDialog("Hora inválida", "El formato de la hora de inicio debe ser HH:MM.", "warning");
      return;
    }

    if (!nuevaHoraFin.trim()) {
      showDialog("Falta información", "Ingresa la hora de fin.", "warning");
      return;
    }

    if (!patronHora.test(nuevaHoraFin.trim())) {
      showDialog("Hora inválida", "El formato de la hora de fin debe ser HH:MM.", "warning");
      return;
    }

    if (nuevaHoraFin.trim() <= nuevaHoraInicio.trim()) {
      showDialog("Horario inválido", "La hora de finalización debe ser posterior a la hora de inicio.", "warning");
      return;
    }

    try {
      setReprogramando(true);

      await api.put(
        `/api/citas/${citaAReprogramar.id_PK}/reprogramar`,
        {
          fecha: nuevaFecha.trim(),
          hora_inicio: nuevaHoraInicio.trim(),
          hora_fin: nuevaHoraFin.trim(),
          motivo: nuevoMotivo.trim() || null,
          notas: nuevasNotas.trim() || null,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      setModalReprogramar(false);
      const idReprogramada = citaAReprogramar.id_PK;
      setCitaAReprogramar(null);
      await cargarDatos();

      showDialog(
        "Cita reprogramada",
        `La cita #${idReprogramada} ha sido actualizada y sincronizada en Google Calendar con éxito.`,
        "success"
      );
    } catch (err: any) {
      showDialog(
        "Error al reprogramar",
        err?.response?.data?.detail || "No fue posible reprogramar la cita médica.",
        "error"
      );
    } finally {
      setReprogramando(false);
    }
  };

  
  const abrirModalEliminar = (cita: Cita) => {
    setCitaAEliminar(cita);
    setModalEliminar(true);
  };

  
  const confirmarEliminar = async () => {
    if (!token || !citaAEliminar) return;

    try {
      setEliminando(true);

      await api.delete(`/api/citas/${citaAEliminar.id_PK}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      setModalEliminar(false);
      const idEliminado = citaAEliminar.id_PK;
      setCitaAEliminar(null);
      await cargarDatos();

      showDialog(
        "Cita eliminada",
        `La cita #${idEliminado} fue cancelada y removida de Google Calendar.`,
        "success"
      );
    } catch (err: any) {
      const detalle = err?.response?.data?.detail || "";
      const status = err?.response?.status;

      setModalEliminar(false);
      setCitaAEliminar(null);

      if (status === 400 && detalle.includes("turno")) {
        showDialog(
          "Acción bloqueada",
          "Esta cita ya cuenta con un turno registrado en la cola de atención.",
          "warning"
        );
      } else if (status === 403) {
        showDialog(
          "Permisos insuficientes",
          "No dispones de los permisos necesarios para eliminar citas.",
          "error"
        );
      } else {
        showDialog(
          "Error al eliminar",
          detalle || "No fue posible eliminar la cita médica.",
          "error"
        );
      }
    } finally {
      setEliminando(false);
    }
  };

  if (!cargandoAuth && rolId !== 4) {
    return (
      <View style={styles.deniedContainer}>
        <View style={styles.deniedCard}>
          <View style={styles.deniedIconBox}>
            <FontAwesome name="lock" size={32} color="#D65A5A" />
          </View>
          <Text style={styles.deniedTitle}>Acceso Restringido</Text>
          <Text style={styles.deniedSubtitle}>
            El módulo de gestión y agenda de citas médicas está reservado exclusivamente para el personal con rol de Recepción.
          </Text>
          <Pressable
            style={styles.deniedButton}
            onPress={() => {
              if (rolId === 1) router.replace("/admin");
              else if (rolId === 2) router.replace("/doctor");
              else if (rolId === 3) router.replace("/paciente");
              else router.replace("/login");
            }}
          >
            <FontAwesome name="arrow-left" size={14} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.deniedButtonText}>Volver a mi Panel Principal</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      
      <View style={styles.header}>
        <View>
          <Text style={styles.smallTitle}>RECEPCIÓN</Text>
          <Text style={styles.title}>Citas Médicas</Text>
          <Text style={styles.subtitle}>
            Consulta, programa y sincroniza la agenda de consultas.
          </Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            style={styles.remindersButton}
            onPress={dispararRecordatorios}
            disabled={disparandoRecordatorios}
          >
            {disparandoRecordatorios ? (
              <ActivityIndicator size="small" color="#247F76" />
            ) : (
              <View style={styles.buttonInner}>
                <FontAwesome name="bell" size={13} color="#247F76" style={styles.buttonIcon} />
                <Text style={styles.remindersButtonText}>Recordatorios</Text>
              </View>
            )}
          </Pressable>

          <Pressable
            style={styles.waitingButton}
            onPress={() => router.push("/recepcion/cola")}
          >
            <View style={styles.buttonInner}>
              <FontAwesome name="list-ol" size={13} color="#247F76" style={styles.buttonIcon} />
              <Text style={styles.waitingButtonText}>Lista de espera</Text>
            </View>
          </Pressable>

          <Pressable
            style={styles.newAppointmentButton}
            onPress={() => router.push("/recepcion/citas/crear")}
          >
            <View style={styles.buttonInner}>
              <FontAwesome name="plus" size={13} color="#FFFFFF" style={styles.buttonIcon} />
              <Text style={styles.newAppointmentText}>Nueva cita</Text>
            </View>
          </Pressable>
        </View>
      </View>

      
      <View style={styles.calendarIntegrationCard}>
        <View style={styles.calendarIntegrationLeft}>
          <View style={styles.calendarIconContainer}>
            <FontAwesome name="calendar" size={17} color="#247F76" />
          </View>

          <View style={styles.calendarIntegrationInfo}>
            <Text style={styles.calendarIntegrationTitle}>
              Google Calendar
            </Text>

            <Text style={styles.calendarIntegrationStatus}>
              {isCalendarConnected
                ? "Cuenta conectada. Sincronización activa para citas médicas."
                : "No conectada. Se sincronizará si el médico asignado tiene cuenta vinculada."}
            </Text>
          </View>
        </View>

        <View style={styles.calendarIntegrationRight}>
          {cargandoCalendar ? (
            <ActivityIndicator size="small" color="#247F76" />
          ) : isCalendarConnected ? (
            <Pressable
              style={styles.unlinkSmallBtn}
              onPress={desconectarGoogle}
            >
              <FontAwesome
                name="chain-broken"
                size={11}
                color="#FFFFFF"
                style={{ marginRight: 6 }}
              />
              <Text style={styles.unlinkSmallBtnText}>
                Desvincular
              </Text>
            </Pressable>
          ) : (
            <Pressable
              style={styles.linkSmallBtn}
              onPress={conectarGoogle}
            >
              <FontAwesome
                name="google"
                size={12}
                color="#FFFFFF"
                style={{ marginRight: 6 }}
              />
              <Text style={styles.linkSmallBtnText}>
                Vincular cuenta
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      
      <View style={styles.searchContainer}>
        <FontAwesome name="search" size={15} color="#8A9A98" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          value={busqueda}
          onChangeText={setBusqueda}
          placeholder="Buscar por ID, paciente o doctor..."
          placeholderTextColor="#8A9A98"
        />
        {busqueda ? (
          <Pressable
            style={styles.clearButton}
            onPress={() => setBusqueda("")}
          >
            <FontAwesome name="times" size={14} color="#82938F" />
          </Pressable>
        ) : null}
      </View>

      
      <View style={styles.filtersWrapper}>
        <View style={styles.filterChipsRow}>
          <Pressable
            style={[
              styles.filterChip,
              filtroTiempo === "todas" && styles.filterChipActive,
            ]}
            onPress={() => setFiltroTiempo("todas")}
          >
            <FontAwesome
              name="calendar"
              size={12}
              color={filtroTiempo === "todas" ? "#FFFFFF" : "#56726D"}
              style={styles.chipIcon}
            />
            <Text
              style={[
                styles.filterChipText,
                filtroTiempo === "todas" && styles.filterChipTextActive,
              ]}
            >
              Todas
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.filterChip,
              filtroTiempo === "hoy" && styles.filterChipActive,
            ]}
            onPress={() => setFiltroTiempo("hoy")}
          >
            <FontAwesome
              name="clock-o"
              size={12}
              color={filtroTiempo === "hoy" ? "#FFFFFF" : "#56726D"}
              style={styles.chipIcon}
            />
            <Text
              style={[
                styles.filterChipText,
                filtroTiempo === "hoy" && styles.filterChipTextActive,
              ]}
            >
              Hoy
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.filterChip,
              filtroTiempo === "semana" && styles.filterChipActive,
            ]}
            onPress={() => setFiltroTiempo("semana")}
          >
            <FontAwesome
              name="calendar-check-o"
              size={12}
              color={filtroTiempo === "semana" ? "#FFFFFF" : "#56726D"}
              style={styles.chipIcon}
            />
            <Text
              style={[
                styles.filterChipText,
                filtroTiempo === "semana" && styles.filterChipTextActive,
              ]}
            >
              Próximos 7 días
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.filterChip,
              filtroTiempo === "fecha" && styles.filterChipActive,
            ]}
            onPress={() => {
              if (filtroTiempo !== "fecha") {
                setFiltroTiempo("fecha");
                if (!fechaFiltro) setFechaFiltro(obtenerFechaHoy());
              }
            }}
          >
            <FontAwesome
              name="filter"
              size={12}
              color={filtroTiempo === "fecha" ? "#FFFFFF" : "#56726D"}
              style={styles.chipIcon}
            />
            <Text
              style={[
                styles.filterChipText,
                filtroTiempo === "fecha" && styles.filterChipTextActive,
              ]}
            >
              Por fecha
            </Text>
          </Pressable>
        </View>

        {filtroTiempo === "fecha" && (
          <View style={styles.datePickerContainer}>
            <View style={{ flex: 1, maxWidth: 300 }}>
              <SelectorFecha
                value={fechaFiltro}
                onChange={setFechaFiltro}
                placeholder="Seleccionar día de agenda"
              />
            </View>
          </View>
        )}
      </View>

      
      <View style={styles.summaryCard}>
        <View style={styles.summaryLeft}>
          <Text style={styles.summaryNumber}>{citasFiltradas.length}</Text>
          <Text style={styles.summaryText}>
            {filtroTiempo === "todas"
              ? "Citas registradas"
              : filtroTiempo === "hoy"
              ? "Citas programadas para hoy"
              : filtroTiempo === "semana"
              ? "Citas en los próximos 7 días"
              : `Citas para ${fechaFiltro || "la fecha seleccionada"}`}
          </Text>
        </View>
        <FontAwesome name="calendar" size={38} color="#A7DFD6" />
      </View>

      
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Agenda Cronológica</Text>
        <Pressable style={styles.refreshButton} onPress={cargarDatos}>
          <FontAwesome name="refresh" size={13} color="#247F76" style={{ marginRight: 6 }} />
          <Text style={styles.refreshButtonText}>Actualizar</Text>
        </Pressable>
      </View>

      {cargando ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#247F76" />
          <Text style={styles.loadingText}>Cargando citas...</Text>
        </View>
      ) : error ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorTitle}>No se pudieron cargar las citas</Text>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryButton} onPress={cargarDatos}>
            <Text style={styles.retryText}>Reintentar</Text>
          </Pressable>
        </View>
      ) : citasFiltradas.length === 0 ? (
        <View style={styles.emptyCard}>
          <FontAwesome name="calendar-times-o" size={42} color="#8A9A98" style={{ marginBottom: 14 }} />
          <Text style={styles.emptyTitle}>No hay citas para mostrar</Text>
          <Text style={styles.emptyText}>
            {busqueda
              ? "No se encontraron coincidencias para la búsqueda actual."
              : "No hay citas programadas con el filtro seleccionado."}
          </Text>
        </View>
      ) : (
        citasFiltradas.map((cita) => {
          const cola = obtenerColaDeCita(cita.id_PK);
          const registrada = !!cola;
          const atendida = cola?.estado === "atendido";
          const tieneGoogleCalendar = !!cita.google_event_id;

          return (
            <View
              key={cita.id_PK}
              style={[styles.citaCard, atendida && styles.citaCardAtendida]}
            >
              
              <View style={styles.citaHeader}>
                <View style={{ flex: 1 }}>
                  <View style={styles.citaTitleRow}>
                    <Text style={styles.citaTitle}>Cita #{cita.id_PK}</Text>
                    {tieneGoogleCalendar ? (
                      <View style={styles.googleBadge}>
                        <FontAwesome name="calendar-check-o" size={11} color="#17685F" style={{ marginRight: 5 }} />
                        <Text style={styles.googleBadgeText}>Google Calendar</Text>
                      </View>
                    ) : (
                      <View style={styles.localBadge}>
                        <FontAwesome name="calendar-o" size={11} color="#687F7B" style={{ marginRight: 5 }} />
                        <Text style={styles.localBadgeText}>Local</Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.dateTimeRow}>
                    <FontAwesome name="calendar" size={12} color="#82938F" style={{ marginRight: 6 }} />
                    <Text style={styles.citaDate}>
                      {cita.fecha || "Sin fecha"} · {cita.hora_inicio || "—"} a{" "}
                      {cita.hora_fin || "—"}
                    </Text>
                  </View>
                </View>

                <View style={styles.headerRight}>
                  <View style={styles.status}>
                    <Text style={styles.statusText}>
                      {cita.estado === "no_asistio"
                        ? "no asistió"
                        : cita.no_realizada && cita.estado !== "cancelada"
                        ? "no realizada"
                        : cita.estado || "programada"}
                    </Text>
                  </View>

                  
                  {!atendida && (
                    <Pressable
                      style={styles.rescheduleButton}
                      onPress={() => abrirModalReprogramar(cita)}
                    >
                      <FontAwesome name="calendar-plus-o" size={14} color="#247F76" />
                    </Pressable>
                  )}

                  
                  {!registrada && (
                    <Pressable
                      style={styles.deleteButton}
                      onPress={() => abrirModalEliminar(cita)}
                    >
                      <FontAwesome name="trash" size={15} color="#D65A5A" />
                    </Pressable>
                  )}
                </View>
              </View>

              <View style={styles.divider} />

              
              <View style={styles.infoRow}>
                <View style={styles.infoLabelContainer}>
                  <FontAwesome name="user" size={12} color="#247F76" style={styles.infoIcon} />
                  <Text style={styles.infoLabel}>Paciente:</Text>
                </View>
                <Text style={styles.infoValue}>
                  {obtenerNombrePaciente(cita.paciente_id_FK)}
                </Text>
              </View>

              
              <View style={styles.infoRow}>
                <View style={styles.infoLabelContainer}>
                  <FontAwesome name="user-md" size={13} color="#247F76" style={styles.infoIcon} />
                  <Text style={styles.infoLabel}>Doctor:</Text>
                </View>
                <Text style={styles.infoValue}>
                  {obtenerNombreDoctor(cita.doctor_id_FK)}
                </Text>
              </View>

              
              {cita.motivo && (
                <View style={styles.infoRow}>
                  <View style={styles.infoLabelContainer}>
                    <FontAwesome name="stethoscope" size={12} color="#247F76" style={styles.infoIcon} />
                    <Text style={styles.infoLabel}>Motivo:</Text>
                  </View>
                  <Text style={styles.infoValue}>{cita.motivo}</Text>
                </View>
              )}

              
              {cita.notas && (
                <View style={styles.infoRow}>
                  <View style={styles.infoLabelContainer}>
                    <FontAwesome name="file-text-o" size={12} color="#247F76" style={styles.infoIcon} />
                    <Text style={styles.infoLabel}>Notas:</Text>
                  </View>
                  <Text style={styles.infoValue}>{cita.notas}</Text>
                </View>
              )}

              {!!cita.sala_nombre && (
                <View style={styles.infoRow}>
                  <View style={styles.infoLabelContainer}>
                    <FontAwesome name="building-o" size={12} color="#247F76" style={styles.infoIcon} />
                    <Text style={styles.infoLabel}>Sala:</Text>
                  </View>
                  <Text style={styles.infoValue}>{cita.sala_nombre}</Text>
                </View>
              )}

              {cita.requiere_equipo && (
                <View style={styles.infoRow}>
                  <View style={styles.infoLabelContainer}>
                    <FontAwesome name="wrench" size={12} color="#247F76" style={styles.infoIcon} />
                    <Text style={styles.infoLabel}>Equipo:</Text>
                  </View>
                  <Text style={styles.infoValue}>
                    {cita.equipo_nombre || "—"}
                    {cita.accion_equipo ? ` · Acción: ${cita.accion_equipo}` : ""}
                  </Text>
                </View>
              )}

              
              {atendida ? (
                <View style={styles.attendedBanner}>
                  <View style={styles.attendedHeader}>
                    <FontAwesome name="check-circle" size={15} color="#17685F" style={{ marginRight: 6 }} />
                    <Text style={styles.attendedBannerTitle}>PACIENTE ATENDIDO</Text>
                  </View>
                  <View style={styles.registeredInfoRow}>
                    <Text style={styles.attendedInfo}>
                      Turno: {cola?.numero_cola || "—"}
                    </Text>
                    {cola?.numero_consultorio && (
                      <Text style={styles.attendedInfo}>
                        Consultorio: {cola.numero_consultorio}
                      </Text>
                    )}
                  </View>
                  <Text style={styles.attendedNote}>
                    Hora de llegada:{" "}
                    {cola?.hora_registro
                      ? new Date(cola.hora_registro).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : "—"}
                  </Text>
                </View>
              ) : registrada ? (
                <View style={styles.registeredBanner}>
                  <View style={styles.registeredHeader}>
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <FontAwesome name="check" size={13} color="#247F76" style={{ marginRight: 6 }} />
                      <Text style={styles.registeredText}>LLEGADA REGISTRADA</Text>
                    </View>
                    <View style={styles.queueStatusBadge}>
                      <FontAwesome
                        name={cola?.estado === "llamado" ? "bell" : "clock-o"}
                        size={11}
                        color={cola?.estado === "llamado" ? "#C77C0A" : "#31534D"}
                        style={{ marginRight: 5 }}
                      />
                      <Text
                        style={[
                          styles.registeredEstado,
                          cola?.estado === "llamado" && styles.registeredEstadoLlamado,
                        ]}
                      >
                        {cola?.estado === "llamado" ? "LLAMADO" : "EN ESPERA"}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.registeredInfoRow}>
                    <Text style={styles.registeredInfo}>
                      <Text style={styles.registeredInfoLabel}>Turno: </Text>
                      {cola?.numero_cola || "—"}
                    </Text>
                    {cola?.numero_consultorio && (
                      <Text style={styles.registeredInfo}>
                        <Text style={styles.registeredInfoLabel}>Consultorio: </Text>
                        {cola.numero_consultorio}
                      </Text>
                    )}
                    <Text style={styles.registeredInfo}>
                      <Text style={styles.registeredInfoLabel}>Prioridad: </Text>
                      {cola?.prioridad || "normal"}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.actionsFooterRow}>
                  <Pressable
                    style={styles.arrivalButton}
                    onPress={() => abrirModalLlegada(cita)}
                  >
                    <FontAwesome
                      name="check"
                      size={13}
                      color="#FFFFFF"
                      style={{ marginRight: 7 }}
                    />
                    <Text style={styles.arrivalButtonText}>
                      Registrar llegada
                    </Text>
                  </Pressable>

                  {cita.estado !== "no_asistio" &&
                    cita.estado !== "cancelada" && (
                      <Pressable
                        style={ex2.noAsistio}
                        onPress={() => marcarNoAsistio(cita)}
                      >
                        <FontAwesome
                          name="user-times"
                          size={13}
                          color="#B42318"
                          style={{ marginRight: 7 }}
                        />
                        <Text style={ex2.noAsistioTexto}>
                          Marcar no asistió
                        </Text>
                      </Pressable>
                    )}
                </View>
              )}
            </View>
          );
        })
      )}

      
      <Modal
        visible={modalLlegada}
        transparent
        animationType="fade"
        onRequestClose={() => setModalLlegada(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Registrar llegada</Text>
            <Text style={styles.modalSubtitle}>
              Cita #{citaSeleccionada?.id_PK} · {obtenerNombrePaciente(citaSeleccionada?.paciente_id_FK ?? null)}
            </Text>

            <Text style={styles.modalLabel}>Prioridad de atención</Text>
            <View style={styles.priorityRow}>
              <Pressable
                style={[
                  styles.priorityBtn,
                  prioridad === "normal" && styles.priorityBtnActive,
                ]}
                onPress={() => setPrioridad("normal")}
              >
                <Text
                  style={[
                    styles.priorityText,
                    prioridad === "normal" && styles.priorityTextActive,
                  ]}
                >
                  Normal
                </Text>
              </Pressable>

              <Pressable
                style={[
                  styles.priorityBtn,
                  prioridad === "urgente" && styles.priorityBtnUrgent,
                ]}
                onPress={() => setPrioridad("urgente")}
              >
                <Text
                  style={[
                    styles.priorityText,
                    prioridad === "urgente" && styles.priorityTextActive,
                  ]}
                >
                  Urgente
                </Text>
              </Pressable>
            </View>

            <Pressable
              style={[
                styles.confirmButton,
                registrando && styles.confirmButtonDisabled,
              ]}
              onPress={confirmarLlegada}
              disabled={registrando}
            >
              {registrando ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmButtonText}>Confirmar llegada</Text>
              )}
            </Pressable>

            <Pressable
              style={styles.cancelButton}
              onPress={() => setModalLlegada(false)}
              disabled={registrando}
            >
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      
      <Modal
        visible={modalReprogramar}
        transparent
        animationType="fade"
        onRequestClose={() => setModalReprogramar(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalKeyboardArea}
        >
        <View style={[styles.modalOverlay, isCompact && styles.modalOverlayCompact]}>
          <View style={[styles.modalBox, styles.rescheduleModalBox]}>
            <ScrollView
              style={styles.rescheduleScroll}
              contentContainerStyle={styles.rescheduleScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
            <View style={styles.modalHeaderIconContainer}>
              <FontAwesome name="calendar-plus-o" size={26} color="#247F76" />
            </View>

            <Text style={styles.modalTitle}>Reprogramar Cita</Text>
            <Text style={styles.modalSubtitle}>
              Cita #{citaAReprogramar?.id_PK} · {obtenerNombrePaciente(citaAReprogramar?.paciente_id_FK ?? null)}
            </Text>

            <Text style={styles.modalLabel}>Nueva Fecha</Text>
            <View style={{ marginBottom: 14 }}>
              <SelectorFecha
                value={nuevaFecha}
                min={fechaLocalISO(new Date())}
                onChange={setNuevaFecha}
                placeholder="Seleccionar nueva fecha"
              />
            </View>

            <View style={[styles.modalTimeRow, isCompact && styles.modalTimeColumn]}>
              <View style={styles.modalTimeField}>
                <Text style={styles.modalLabel}>Hora Inicio</Text>
                <SelectorHora
                  value={nuevaHoraInicio}
                  onChange={setNuevaHoraInicio}
                  placeholder="10:00"
                />
              </View>

              <View style={styles.modalTimeField}>
                <Text style={styles.modalLabel}>Hora Fin</Text>
                <SelectorHora
                  value={nuevaHoraFin}
                  min={nuevaHoraInicio || undefined}
                  onChange={setNuevaHoraFin}
                  placeholder="10:30"
                />
              </View>
            </View>

            <Text style={styles.modalLabel}>Motivo (opcional)</Text>
            <TextInput
              style={[styles.modalInput, { marginBottom: 14 }]}
              value={nuevoMotivo}
              onChangeText={setNuevoMotivo}
              placeholder="Motivo de la consulta"
              placeholderTextColor="#8A9A98"
              maxLength={250}
            />

            <Text style={styles.modalLabel}>Notas (opcional)</Text>
            <TextInput
              style={[styles.modalInput, styles.modalNotesInput]}
              value={nuevasNotas}
              onChangeText={setNuevasNotas}
              placeholder="Agrega información adicional"
              placeholderTextColor="#8A9A98"
              maxLength={1000}
              multiline
              textAlignVertical="top"
            />

            <View style={styles.syncHintBox}>
              <FontAwesome name="calendar-check-o" size={13} color="#247F76" style={{ marginRight: 6 }} />
              <Text style={styles.syncHintText}>
                La actualización se sincronizará automáticamente en Google Calendar.
              </Text>
            </View>

            <Pressable
              style={[
                styles.confirmButton,
                reprogramando && styles.confirmButtonDisabled,
              ]}
              onPress={confirmarReprogramacion}
              disabled={reprogramando}
            >
              {reprogramando ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmButtonText}>Guardar Reprogramación</Text>
              )}
            </Pressable>

            <Pressable
              style={styles.cancelButton}
              onPress={() => setModalReprogramar(false)}
              disabled={reprogramando}
            >
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </Pressable>
            </ScrollView>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      
      <Modal
        visible={modalEliminar}
        transparent
        animationType="fade"
        onRequestClose={() => setModalEliminar(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.deleteIconContainer}>
              <FontAwesome name="trash" size={28} color="#D65A5A" />
            </View>

            <Text style={styles.modalTitle}>Cancelar y Eliminar Cita</Text>
            <Text style={styles.modalSubtitle}>
              ¿Deseas cancelar definitivamente la cita #{citaAEliminar?.id_PK}?
            </Text>

            <Text style={styles.deleteWarning}>
              Esta acción eliminará el evento de Google Calendar y no se puede deshacer.
            </Text>

            <Pressable
              style={[
                styles.deleteConfirmButton,
                eliminando && styles.confirmButtonDisabled,
              ]}
              onPress={confirmarEliminar}
              disabled={eliminando}
            >
              {eliminando ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.deleteConfirmText}>Sí, cancelar cita</Text>
              )}
            </Pressable>

            <Pressable
              style={styles.cancelButton}
              onPress={() => setModalEliminar(false)}
              disabled={eliminando}
            >
              <Text style={styles.cancelButtonText}>Volver</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

    </ScrollView>
  );
}

const createStyles = (c: Theme) => {
  const isDark = c.mode === "dark";
  const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.bg },

  content: {
    padding: 30,
    paddingBottom: 50,
    maxWidth: 1100,
    width: "100%",
    alignSelf: "center",
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
    flexWrap: "wrap",
    gap: 14,
  },

  smallTitle: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 2,
    color: c.primary,
    marginBottom: 5,
  },

  title: { fontSize: 30, fontWeight: "900", color: c.text },

  subtitle: { fontSize: 13, color: c.muted, marginTop: 4 },

  headerActions: {
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    flexGrow: 1,
    flexBasis: 320,
    minWidth: 0,
    gap: 10,
  },

  buttonInner: {
    flexDirection: "row",
    alignItems: "center",
  },

  buttonIcon: {
    marginRight: 6,
  },

  remindersButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexGrow: 1,
    flexBasis: 145,
    minWidth: 0,
    minHeight: 42,
    backgroundColor: c.card,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.border,
  },

  remindersButtonText: {
    color: c.primary,
    fontSize: 12,
    fontWeight: "800",
  },

  waitingButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexGrow: 1,
    flexBasis: 145,
    minWidth: 0,
    minHeight: 42,
    backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0",
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#247F76",
  },

  waitingButtonText: {
    color: c.primary,
    fontSize: 12,
    fontWeight: "800",
  },

  newAppointmentButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexGrow: 1,
    flexBasis: 145,
    minWidth: 0,
    minHeight: 42,
    backgroundColor: c.primary,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
  },

  newAppointmentText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },

  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.card,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: c.border,
  },

  searchIcon: { marginRight: 8 },

  searchInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14,
    color: c.text,
  },

  clearButton: { padding: 6 },

  filtersWrapper: {
    marginBottom: 20,
  },

  filterChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.card,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.border,
  },

  filterChipActive: {
    backgroundColor: c.primary,
    borderColor: "#247F76",
  },

  chipIcon: {
    marginRight: 6,
  },

  filterChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: c.muted,
  },

  filterChipTextActive: {
    color: "#FFFFFF",
  },

  datePickerContainer: {
    marginTop: 12,
  },

  summaryCard: {
    backgroundColor: c.primary,
    borderRadius: 20,
    padding: 22,
    marginBottom: 24,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  summaryLeft: {
    flex: 1,
  },

  summaryNumber: { fontSize: 32, fontWeight: "900", color: "#FFFFFF" },

  summaryText: { fontSize: 13, color: "#DCEFEB", marginTop: 4 },

  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: c.text,
  },

  refreshButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0",
    borderRadius: 8,
  },

  refreshButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: c.primary,
  },

  center: { alignItems: "center", paddingVertical: 50 },

  loadingText: { marginTop: 12, color: c.muted, fontSize: 13 },

  emptyCard: {
    backgroundColor: c.card,
    borderRadius: 18,
    padding: 35,
    alignItems: "center",
    borderWidth: 1,
    borderColor: c.border,
  },

  emptyTitle: { fontSize: 16, fontWeight: "800", color: c.text },

  emptyText: {
    fontSize: 12,
    color: c.muted,
    marginTop: 6,
    textAlign: "center",
  },

  errorCard: {
    backgroundColor: c.card,
    borderRadius: 18,
    padding: 25,
    borderWidth: 1,
    borderColor: c.border,
  },

  errorTitle: { fontSize: 15, fontWeight: "800", color: "#8A4B4B" },

  errorText: { fontSize: 12, color: c.muted, marginTop: 6 },

  retryButton: {
    marginTop: 18,
    backgroundColor: c.primary,
    paddingVertical: 11,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignSelf: "flex-start",
  },

  retryText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },

  citaCard: {
    backgroundColor: c.card,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: c.border,
  },

  citaCardAtendida: {
    backgroundColor: c.bg,
    borderColor: "#BBE4DC",
  },

  citaHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  citaTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },

  citaTitle: { fontSize: 15, fontWeight: "800", color: c.text },

  googleBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E2F6F2",
    borderRadius: 8,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },

  googleBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: c.primary,
  },

  localBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "#EEF2F1",
    borderRadius: 8,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },

  localBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: c.muted,
  },

  dateTimeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 5,
  },

  citaDate: { fontSize: 12, color: c.muted },

  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  status: {
    backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0",
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },

  statusText: { fontSize: 11, fontWeight: "700", color: c.primary, textTransform: "capitalize" },

  rescheduleButton: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: c.border,
  },

  deleteButton: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: isDark ? "rgba(248,113,113,0.18)" : "#FFF5F5",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E8A3A3",
  },

  divider: {
    height: 1,
    backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "#EEF2F1",
    marginVertical: 14,
  },

  infoRow: {
    flexDirection: "row",
    marginBottom: 7,
    alignItems: "flex-start",
  },

  infoLabelContainer: {
    flexDirection: "row",
    alignItems: "center",
    width: 100,
  },

  infoIcon: {
    marginRight: 6,
  },

  infoLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: c.text,
  },

  infoValue: {
    fontSize: 12,
    color: c.muted,
    flex: 1,
    flexWrap: "wrap",
  },

  actionsFooterRow: {
    marginTop: 14,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "stretch",
    gap: 10,
  },

  arrivalButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexGrow: 1,
    flexBasis: 150,
    minWidth: 0,
    minHeight: 44,
    paddingVertical: 11,
    paddingHorizontal: 14,
    backgroundColor: c.primary,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: c.primary,
  },

  arrivalButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
    textAlign: "center",
    flexShrink: 1,
  },

  registeredBanner: {
    marginTop: 12,
    backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0",
    borderRadius: 12,
    padding: 13,
    borderWidth: 1,
    borderColor: "#247F76",
  },

  registeredHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    flexWrap: "wrap",
    gap: 6,
  },

  registeredText: {
    fontSize: 11,
    fontWeight: "900",
    color: c.primary,
    letterSpacing: 0.5,
  },

  queueStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
  },

  registeredEstado: {
    fontSize: 11,
    fontWeight: "800",
    color: c.text,
  },

  registeredEstadoLlamado: { color: "#C77C0A" },

  registeredInfoRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },

  registeredInfo: {
    fontSize: 12,
    fontWeight: "700",
    color: c.text,
  },

  registeredInfoLabel: { color: c.muted, fontWeight: "700" },

  attendedBanner: {
    marginTop: 12,
    backgroundColor: "#DCEFEB",
    borderRadius: 12,
    padding: 13,
    borderWidth: 1,
    borderColor: "#247F76",
  },

  attendedHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },

  attendedBannerTitle: {
    fontSize: 11,
    fontWeight: "900",
    color: c.primary,
    letterSpacing: 0.5,
  },

  attendedInfo: {
    fontSize: 12,
    fontWeight: "800",
    color: c.primary,
  },

  attendedNote: {
    fontSize: 11,
    color: c.text,
    fontWeight: "600",
    marginTop: 6,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 35, 32, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 18,
  },

  modalOverlayCompact: {
    paddingHorizontal: 14,
  },

  modalBox: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: c.card,
    borderRadius: 24,
    padding: 24,
  },

  modalKeyboardArea: {
    flex: 1,
  },

  rescheduleModalBox: {
    maxWidth: 540,
    maxHeight: "100%",
    padding: 0,
    overflow: "hidden",
  },

  rescheduleScroll: {
    flexShrink: 1,
  },

  rescheduleScrollContent: {
    padding: 22,
    paddingBottom: 14,
  },

  modalHeaderIconContainer: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 12,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: c.text,
    textAlign: "center",
  },

  modalSubtitle: {
    fontSize: 13,
    color: c.muted,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 18,
  },

  modalLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: c.text,
    marginBottom: 6,
  },

  modalTimeRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
  },

  modalTimeColumn: {
    flexDirection: "column",
    gap: 10,
  },

  modalTimeField: {
    flex: 1,
    minWidth: 0,
  },

  modalInput: {
    height: 46,
    backgroundColor: isDark ? "#1E2631" : "#FBFEFD",
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#294F49",
  },

  modalNotesInput: {
    height: 100,
    minHeight: 84,
    paddingTop: 12,
    marginBottom: 14,
  },

  syncHintBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0",
    borderRadius: 10,
    padding: 10,
    marginBottom: 18,
  },

  syncHintText: {
    fontSize: 11,
    color: c.primary,
    fontWeight: "600",
    flex: 1,
  },

  priorityRow: { flexDirection: "row", gap: 10, marginBottom: 20 },

  priorityBtn: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.border,
    alignItems: "center",
  },

  priorityBtnActive: {
    backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0",
    borderColor: "#247F76",
  },

  priorityBtnUrgent: {
    backgroundColor: isDark ? "rgba(248,113,113,0.18)" : "#FFF5F5",
    borderColor: "#D65A5A",
  },

  priorityText: { fontSize: 13, fontWeight: "700", color: "#58716C" },

  priorityTextActive: { color: c.text },

  confirmButton: {
    backgroundColor: c.primary,
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: "center",
  },

  confirmButtonDisabled: { opacity: 0.65 },

  confirmButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },

  cancelButton: { paddingVertical: 12, alignItems: "center" },

  cancelButtonText: { color: "#647572", fontSize: 13, fontWeight: "700" },

  deleteIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: isDark ? "rgba(248,113,113,0.18)" : "#FFF5F5",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E8A3A3",
  },

  deleteWarning: {
    fontSize: 12,
    color: "#D65A5A",
    textAlign: "center",
    fontWeight: "700",
    marginBottom: 18,
    marginTop: 4,
    lineHeight: 16,
  },

  deleteConfirmButton: {
    backgroundColor: "#D65A5A",
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: "center",
  },

  deleteConfirmText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },

  calendarIntegrationCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#D8EAE4",
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 14,
  },

  calendarIntegrationLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
    gap: 12,
  },

  calendarIconContainer: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: isDark
      ? "rgba(8,191,164,0.18)"
      : "#E2F4F0",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  calendarIntegrationInfo: {
    flex: 1,
    minWidth: 0,
  },

  calendarIntegrationTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: c.text,
  },

  calendarIntegrationStatus: {
    fontSize: 11,
    color: c.muted,
    marginTop: 4,
    lineHeight: 16,
    flexShrink: 1,
  },

  calendarIntegrationRight: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    flexShrink: 0,
  },

  linkSmallBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.primary,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 9,
  },

  linkSmallBtnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },

  unlinkSmallBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#D65A5A",
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 9,
  },

  unlinkSmallBtnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },

  deniedContainer: {
    flex: 1,
    backgroundColor: c.bg,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  deniedCard: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: c.card,
    borderRadius: 24,
    padding: 32,
    alignItems: "center",
    borderWidth: 1,
    borderColor: c.border,
    ...sombra({ color: "#000000", x: 0, y: 8, opacity: 0.06, radius: 16, elevation: 4 }),
  },

  deniedIconBox: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: isDark ? "rgba(248,113,113,0.18)" : "#FFF5F5",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#FAD2CE",
  },

  deniedTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: c.text,
    marginBottom: 10,
    textAlign: "center",
  },

  deniedSubtitle: {
    fontSize: 14,
    color: "#718581",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 26,
  },

  deniedButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.primary,
    paddingVertical: 13,
    paddingHorizontal: 22,
    borderRadius: 14,
  },

  deniedButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
});
const ex2 = StyleSheet.create({
  noAsistio: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexGrow: 1,
    flexBasis: 150,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#E5A09A",
    backgroundColor: "#FFF1F0",
  },

  noAsistioTexto: {
    fontSize: 12,
    fontWeight: "800",
    color: "#B42318",
    textAlign: "center",
    flexShrink: 1,
  },
});
  return { styles, ex2 };
};
