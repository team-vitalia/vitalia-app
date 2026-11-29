
import { FontAwesome } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useAppAlert } from "../../../context/AppAlertContext";
import SelectorFecha from "../../../components/SelectorFecha";
import SelectorHora from "../../../components/SelectorHora";
import { useAuth } from "../../../context/AuthContext";
import api from "../../../services/api";
import {
  AsignacionSala,
  Equipo,
  hhmm,
  nombreDia,
} from "../../../services/c2Service";
import { useTheme, type Theme } from "../../../theme/theme";
import { sombra } from "../../../utils/sombra";

interface Paciente {
  id_PK: number;
  nombre: string;
  apellido: string;
}

interface Doctor {
  id_PK: number;
  nombre: string;
  especialidad: string;
  estado: string;
}

export default function CrearCita() {
  const c = useTheme();
  const showAlert = useAppAlert();
  const avisar = (
    titulo: string,
    mensaje: string,
    alAceptar?: () => void,
    tipo: "success" | "error" | "warning" | "info" = "info"
  ) =>
    showAlert(
      titulo,
      mensaje,
      alAceptar ? [{ text: "Aceptar", onPress: alAceptar }] : undefined,
      tipo
    );

  // Detecta cambios de tamaño en web y Android.
  const { width } = useWindowDimensions();
  const compacto = width < 600;

  const { styles, ex } = useMemo(
    () => createStyles(c, compacto),
    [c, compacto]
  );

  const { token, usuario, cargando: cargandoAuth } = useAuth();
  const rolId = usuario?.rol_id ?? usuario?.rol_id_FK;

  // Fecha local para evitar diferencias por zona horaria.
  const ahora = new Date();
  const hoy = [
    ahora.getFullYear(),
    String(ahora.getMonth() + 1).padStart(2, "0"),
    String(ahora.getDate()).padStart(2, "0"),
  ].join("-");

  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [doctores, setDoctores] = useState<Doctor[]>([]);

  const [pacienteId, setPacienteId] = useState<number | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);

  const [fecha, setFecha] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFin, setHoraFin] = useState("");
  const [motivo, setMotivo] = useState("");
  const [notas, setNotas] = useState("");

  const [asignaciones, setAsignaciones] = useState<AsignacionSala[]>([]);
  const [salaId, setSalaId] = useState<number | null>(null);
  const [requiereEquipo, setRequiereEquipo] = useState(false);
  const [equipos, setEquipos] = useState<Equipo[]>([]);
  const [equipoId, setEquipoId] = useState<number | null>(null);
  const [accionEquipo, setAccionEquipo] = useState("");

  const [errores, setErrores] = useState<Record<string, string>>({});
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [mostrarPacientes, setMostrarPacientes] = useState(false);
  const [mostrarDoctores, setMostrarDoctores] = useState(false);

  useEffect(() => {
    if (token) {
      cargarDatos();
    } else if (!cargandoAuth) {
      setCargando(false);
    }
  }, [token, cargandoAuth]);

  const cargarDatos = async () => {
    if (!token) return;

    try {
      setCargando(true);

      const [respuestaPacientes, respuestaDoctores] =
        await Promise.all([
          api.get("/api/pacientes/", {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
          api.get("/api/doctores/", {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
        ]);

      setPacientes(respuestaPacientes.data);
      setDoctores(respuestaDoctores.data);
    } catch (error: any) {
      console.error("Error cargando datos:", error);

      avisar(
        "Error",
        error?.response?.data?.detail ||
          "No fue posible cargar pacientes y doctores.",
        undefined,
        "error"
      );
    } finally {
      setCargando(false);
    }
  };

  // Cargar salas asignadas al doctor seleccionado.
  useEffect(() => {
    setSalaId(null);
    setAsignaciones([]);
    setRequiereEquipo(false);
    setEquipoId(null);
    setEquipos([]);

    if (!doctorId || !token) return;

    api
      .get(`/api/doctor-salas/doctor/${doctorId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      .then((respuesta) => setAsignaciones(respuesta.data))
      .catch(() => setAsignaciones([]));
  }, [doctorId, token]);

  // Cargar equipo de la sala seleccionada.
  useEffect(() => {
    setEquipoId(null);
    setEquipos([]);

    if (!salaId || !token) return;

    api
      .get(`/api/salas/${salaId}/equipamiento`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      .then((respuesta) => setEquipos(respuesta.data))
      .catch(() => setEquipos([]));
  }, [salaId, token]);

  const salasDoctor = Array.from(
    new Map(
      asignaciones.map((a) => [a.sala_id_FK, a])
    ).values()
  );

  const horariosSala = asignaciones.filter(
    (a) => a.sala_id_FK === salaId
  );

  const limpiarError = (campo: string) => {
    setErrores((prev) => {
      const copia = { ...prev };
      delete copia[campo];
      return copia;
    });
  };

  const validarFormulario = (): boolean => {
    const nuevosErrores: Record<string, string> = {};

    if (!pacienteId) {
      nuevosErrores.paciente =
        "Selecciona un paciente de la lista.";
    }

    if (!doctorId) {
      nuevosErrores.doctor =
        "Selecciona un doctor para la atención médica.";
    }

    if (!fecha.trim()) {
      nuevosErrores.fecha =
        "Selecciona la fecha programada.";
    } else if (fecha.trim() < hoy) {
      nuevosErrores.fecha =
        "La fecha no puede ser anterior a hoy.";
    }

    const patronHora = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (!horaInicio.trim()) {
      nuevosErrores.horaInicio =
        "Ingresa la hora de inicio.";
    } else if (!patronHora.test(horaInicio.trim())) {
      nuevosErrores.horaInicio =
        "Formato inválido (HH:MM).";
    }

    if (!horaFin.trim()) {
      nuevosErrores.horaFin =
        "Ingresa la hora de fin.";
    } else if (!patronHora.test(horaFin.trim())) {
      nuevosErrores.horaFin =
        "Formato inválido (HH:MM).";
    } else if (
      horaInicio.trim() &&
      horaFin.trim() <= horaInicio.trim()
    ) {
      nuevosErrores.horaFin =
        "La hora de fin debe ser posterior a la de inicio.";
    }

    if (requiereEquipo) {
      if (!salaId) {
        nuevosErrores.sala =
          "Selecciona una sala para poder usar equipo.";
      } else if (!equipoId) {
        nuevosErrores.equipo =
          "Selecciona el equipo a utilizar.";
      }

      if (!accionEquipo.trim()) {
        nuevosErrores.accion =
          "Indica la acción a realizar con el equipo.";
      }
    }

    setErrores(nuevosErrores);

    return Object.keys(nuevosErrores).length === 0;
  };

  const crearCita = async () => {
    if (!token) {
      avisar("Error", "No hay sesión activa.", undefined, "error");
      return;
    }

    if (!validarFormulario()) {
      avisar(
        "Formulario incompleto",
        "Por favor revisa los campos señalados.",
        undefined,
        "warning"
      );
      return;
    }

    try {
      setGuardando(true);

      await api.post(
        "/api/citas/",
        {
          paciente_id_FK: pacienteId,
          doctor_id_FK: doctorId,
          fecha: fecha.trim(),
          hora_inicio: horaInicio.trim(),
          hora_fin: horaFin.trim(),
          estado: "programada",
          motivo: motivo.trim() || null,
          notas: notas.trim() || null,
          sala_id_FK: salaId,
          requiere_equipo: requiereEquipo,
          equipo_id_FK: requiereEquipo ? equipoId : null,
          accion_equipo: requiereEquipo
            ? accionEquipo.trim()
            : null,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      avisar(
        "Cita creada",
        "La cita se registró y sincronizó correctamente.",
        () => router.replace("/recepcion/citas"),
        "success"
      );
    } catch (error: any) {
      console.error("Error creando cita:", error);

      avisar(
        "Error",
        typeof error?.response?.data?.detail === "string"
          ? error.response.data.detail
          : "No fue posible crear la cita.",
        undefined,
        "error"
      );
    } finally {
      setGuardando(false);
    }
  };

  const pacienteSeleccionado = pacientes.find(
    (paciente) => paciente.id_PK === pacienteId
  );

  const doctorSeleccionado = doctores.find(
    (doctor) => doctor.id_PK === doctorId
  );

  if (cargando || cargandoAuth) {
    return (
      <View style={styles.cargando}>
        <ActivityIndicator size="large" color="#247F76" />
        <Text style={styles.textoCargando}>
          Cargando información...
        </Text>
      </View>
    );
  }

  if (rolId !== 4) {
    return (
      <View style={styles.deniedContainer}>
        <View style={styles.deniedCard}>
          <View style={styles.deniedIconBox}>
            <FontAwesome
              name="lock"
              size={32}
              color="#D65A5A"
            />
          </View>

          <Text style={styles.deniedTitle}>
            Acceso Restringido
          </Text>

          <Text style={styles.deniedSubtitle}>
            La programación de nuevas citas médicas está
            reservada exclusivamente para el personal con
            rol de Recepción.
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
            <FontAwesome
              name="arrow-left"
              size={14}
              color="#FFFFFF"
              style={{ marginRight: 8 }}
            />
            <Text style={styles.deniedButtonText}>
              Volver al Portal
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={Platform.OS === "web"}
    >
      {/* ENCABEZADO */}
      <View style={styles.encabezado}>
        <Pressable
          style={styles.botonRegresar}
          onPress={() => router.back()}
        >
          <FontAwesome
            name="arrow-left"
            size={14}
            color="#247F76"
          />
        </Pressable>

        <View style={styles.encabezadoTexto}>
          <Text style={styles.titulo}>Agendar Cita</Text>
          <Text style={styles.subtitulo}>
            Programa una nueva consulta médica vinculada a
            Google Calendar.
          </Text>
        </View>
      </View>

      {/* INFORMACIÓN DE SINCRONIZACIÓN */}
      <View style={styles.syncCard}>
        <FontAwesome
          name="info-circle"
          size={18}
          color="#247F76"
          style={styles.syncIcon}
        />

        <View style={styles.syncTextContainer}>
          <Text style={styles.syncTitle}>
            Sincronización en tiempo real
          </Text>

          <Text style={styles.syncDescription}>
            Al guardar, se agendará en la base de datos, se
            sincronizará con Google Calendar del doctor y se
            emitirán alertas en tiempo real.
          </Text>
        </View>
      </View>

      {/* PACIENTE */}
      <View style={styles.seccion}>
        <View style={styles.labelRow}>
          <FontAwesome
            name="user"
            size={13}
            color="#247F76"
            style={styles.labelIcon}
          />
          <Text style={styles.etiqueta}>Paciente *</Text>
        </View>

        <Pressable
          style={[
            styles.selector,
            errores.paciente && styles.inputError,
          ]}
          onPress={() => {
            setMostrarPacientes(!mostrarPacientes);
            setMostrarDoctores(false);
          }}
        >
          <Text
            numberOfLines={2}
            style={
              pacienteSeleccionado
                ? styles.textoSelector
                : styles.placeholder
            }
          >
            {pacienteSeleccionado
              ? `${pacienteSeleccionado.nombre} ${pacienteSeleccionado.apellido}`
              : "Selecciona un paciente"}
          </Text>

          <FontAwesome
            name={
              mostrarPacientes
                ? "chevron-up"
                : "chevron-down"
            }
            size={13}
            color="#247F76"
          />
        </Pressable>

        {!!errores.paciente && (
          <Text style={styles.errorTexto}>
            <FontAwesome
              name="exclamation-circle"
              size={11}
              color="#D32F2F"
            />{" "}
            {errores.paciente}
          </Text>
        )}

        {mostrarPacientes && (
          <View style={styles.lista}>
            {pacientes.length === 0 ? (
              <Text style={styles.listaVacia}>
                No hay pacientes registrados.
              </Text>
            ) : (
              pacientes.map((paciente) => (
                <Pressable
                  key={paciente.id_PK}
                  style={styles.opcion}
                  onPress={() => {
                    setPacienteId(paciente.id_PK);
                    setMostrarPacientes(false);
                    limpiarError("paciente");
                  }}
                >
                  <Text style={styles.opcionNombre}>
                    {paciente.nombre} {paciente.apellido}
                  </Text>
                </Pressable>
              ))
            )}
          </View>
        )}
      </View>

      {/* DOCTOR */}
      <View style={styles.seccion}>
        <View style={styles.labelRow}>
          <FontAwesome
            name="user-md"
            size={14}
            color="#247F76"
            style={styles.labelIcon}
          />
          <Text style={styles.etiqueta}>Doctor *</Text>
        </View>

        <Pressable
          style={[
            styles.selector,
            errores.doctor && styles.inputError,
          ]}
          onPress={() => {
            setMostrarDoctores(!mostrarDoctores);
            setMostrarPacientes(false);
          }}
        >
          <Text
            numberOfLines={2}
            style={
              doctorSeleccionado
                ? styles.textoSelector
                : styles.placeholder
            }
          >
            {doctorSeleccionado
              ? `${doctorSeleccionado.nombre} — ${doctorSeleccionado.especialidad}`
              : "Selecciona un doctor"}
          </Text>

          <FontAwesome
            name={
              mostrarDoctores
                ? "chevron-up"
                : "chevron-down"
            }
            size={13}
            color="#247F76"
          />
        </Pressable>

        {!!errores.doctor && (
          <Text style={styles.errorTexto}>
            <FontAwesome
              name="exclamation-circle"
              size={11}
              color="#D32F2F"
            />{" "}
            {errores.doctor}
          </Text>
        )}

        {mostrarDoctores && (
          <View style={styles.lista}>
            {doctores.length === 0 ? (
              <Text style={styles.listaVacia}>
                No hay doctores registrados.
              </Text>
            ) : (
              doctores.map((doctor) => (
                <Pressable
                  key={doctor.id_PK}
                  style={styles.opcion}
                  onPress={() => {
                    setDoctorId(doctor.id_PK);
                    setMostrarDoctores(false);
                    limpiarError("doctor");
                  }}
                >
                  <Text style={styles.opcionNombre}>
                    {doctor.nombre}
                  </Text>
                  <Text style={styles.opcionDetalle}>
                    {doctor.especialidad}
                  </Text>
                </Pressable>
              ))
            )}
          </View>
        )}
      </View>

      {/* FECHA */}
      <View style={styles.seccion}>
        <View style={styles.labelRow}>
          <FontAwesome
            name="calendar"
            size={13}
            color="#247F76"
            style={styles.labelIcon}
          />
          <Text style={styles.etiqueta}>
            Fecha de la cita *
          </Text>
        </View>

        <View style={styles.controlCompleto}>
          <SelectorFecha
            value={fecha}
            min={hoy}
            onChange={(nuevaFecha) => {
              setFecha(nuevaFecha);
              limpiarError("fecha");
            }}
            placeholder="Seleccionar fecha (AAAA-MM-DD)"
          />
        </View>

        {errores.fecha ? (
          <Text style={styles.errorTexto}>
            <FontAwesome
              name="exclamation-circle"
              size={11}
              color="#D32F2F"
            />{" "}
            {errores.fecha}
          </Text>
        ) : (
          <Text style={styles.ayuda}>
            Selecciona el día programado para la consulta.
          </Text>
        )}
      </View>

      {/* HORARIOS */}
      <View style={styles.fila}>
        <View style={styles.campoMitad}>
          <View style={styles.labelRow}>
            <FontAwesome
              name="clock-o"
              size={13}
              color="#247F76"
              style={styles.labelIcon}
            />
            <Text style={styles.etiqueta}>
              Hora de inicio *
            </Text>
          </View>

          <View style={styles.controlHora}>
            <SelectorHora
              value={horaInicio}
              onChange={(nuevaHora) => {
                setHoraInicio(nuevaHora);
                limpiarError("horaInicio");

                if (
                  horaFin &&
                  nuevaHora &&
                  horaFin <= nuevaHora
                ) {
                  setHoraFin("");
                }
              }}
              placeholder="10:00"
            />
          </View>

          {!!errores.horaInicio && (
            <Text style={styles.errorTexto}>
              <FontAwesome
                name="exclamation-circle"
                size={11}
                color="#D32F2F"
              />{" "}
              {errores.horaInicio}
            </Text>
          )}
        </View>

        <View style={styles.campoMitad}>
          <View style={styles.labelRow}>
            <FontAwesome
              name="clock-o"
              size={13}
              color="#247F76"
              style={styles.labelIcon}
            />
            <Text style={styles.etiqueta}>
              Hora de fin *
            </Text>
          </View>

          <View style={styles.controlHora}>
            <SelectorHora
              value={horaFin}
              min={horaInicio || undefined}
              onChange={(nuevaHora) => {
                setHoraFin(nuevaHora);
                limpiarError("horaFin");
              }}
              placeholder="10:30"
            />
          </View>

          {!!errores.horaFin && (
            <Text style={styles.errorTexto}>
              <FontAwesome
                name="exclamation-circle"
                size={11}
                color="#D32F2F"
              />{" "}
              {errores.horaFin}
            </Text>
          )}
        </View>
      </View>

      {/* SALAS Y EQUIPOS */}
      {!!doctorId && (
        <View style={styles.seccion}>
          <View style={styles.labelRow}>
            <FontAwesome
              name="building-o"
              size={13}
              color="#247F76"
              style={styles.labelIcon}
            />
            <Text style={styles.etiqueta}>
              Sala (asignadas al doctor)
            </Text>
          </View>

          {salasDoctor.length === 0 ? (
            <Text style={ex.ayuda}>
              Este doctor no tiene salas asignadas. Pide a
              coordinación que se las asigne.
            </Text>
          ) : (
            <View style={ex.chips}>
              {salasDoctor.map((a) => (
                <Pressable
                  key={a.sala_id_FK}
                  onPress={() =>
                    setSalaId(
                      salaId === a.sala_id_FK
                        ? null
                        : a.sala_id_FK
                    )
                  }
                  style={[
                    ex.chip,
                    salaId === a.sala_id_FK &&
                      ex.chipActivo,
                  ]}
                >
                  <Text
                    style={[
                      ex.chipTexto,
                      salaId === a.sala_id_FK &&
                        ex.chipTextoActivo,
                    ]}
                  >
                    {a.sala_nombre}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {horariosSala.map((a) => (
            <Text key={a.id_PK} style={ex.ayuda}>
              Horario: {nombreDia(a.dia_semana)}{" "}
              {hhmm(a.hora_inicio)} – {hhmm(a.hora_fin)}
            </Text>
          ))}

          {!!errores.sala && (
            <Text style={styles.errorTexto}>
              {errores.sala}
            </Text>
          )}

          {!!salaId && (
            <>
              <Pressable
                style={ex.toggle}
                onPress={() =>
                  setRequiereEquipo((valor) => !valor)
                }
              >
                <View
                  style={[
                    ex.check,
                    requiereEquipo && ex.checkActivo,
                  ]}
                >
                  {requiereEquipo && (
                    <FontAwesome
                      name="check"
                      size={12}
                      color="#FFFFFF"
                    />
                  )}
                </View>

                <Text style={styles.etiqueta}>
                  La cita requiere tomar equipo de la sala
                </Text>
              </Pressable>

              {requiereEquipo && (
                <>
                  {equipos.length === 0 ? (
                    <Text style={ex.ayuda}>
                      Esta sala no tiene equipos registrados.
                    </Text>
                  ) : (
                    <View style={ex.chips}>
                      {equipos.map((e) => (
                        <Pressable
                          key={e.id_PK}
                          onPress={() =>
                            setEquipoId(e.id_PK)
                          }
                          style={[
                            ex.chip,
                            equipoId === e.id_PK &&
                              ex.chipActivo,
                          ]}
                        >
                          <Text
                            style={[
                              ex.chipTexto,
                              equipoId === e.id_PK &&
                                ex.chipTextoActivo,
                            ]}
                          >
                            {e.nombre_equipo}
                            {e.estado ? ` · ${e.estado}` : ""}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {!!errores.equipo && (
                    <Text style={styles.errorTexto}>
                      {errores.equipo}
                    </Text>
                  )}

                  <Text style={[styles.etiqueta, styles.etiquetaAccion]}>
                    Acción a realizar con el equipo
                  </Text>

                  <TextInput
                    style={styles.input}
                    value={accionEquipo}
                    onChangeText={setAccionEquipo}
                    placeholder="Ej. Electrocardiograma, ultrasonido..."
                    placeholderTextColor="#8A9A98"
                    maxLength={250}
                  />

                  {!!errores.accion && (
                    <Text style={styles.errorTexto}>
                      {errores.accion}
                    </Text>
                  )}
                </>
              )}
            </>
          )}
        </View>
      )}

      {/* MOTIVO */}
      <View style={styles.seccion}>
        <View style={styles.labelRow}>
          <FontAwesome
            name="stethoscope"
            size={13}
            color="#247F76"
            style={styles.labelIcon}
          />
          <Text style={styles.etiqueta}>
            Motivo de consulta
          </Text>
        </View>

        <TextInput
          style={styles.input}
          value={motivo}
          onChangeText={setMotivo}
          placeholder="Ej. Chequeo preventivo, dolor lumbar..."
          placeholderTextColor="#8A9A98"
          maxLength={250}
        />
      </View>

      {/* NOTAS */}
      <View style={styles.seccion}>
        <View style={styles.labelRow}>
          <FontAwesome
            name="pencil-square-o"
            size={13}
            color="#247F76"
            style={styles.labelIcon}
          />
          <Text style={styles.etiqueta}>
            Notas adicionales
          </Text>
        </View>

        <TextInput
          style={[styles.input, styles.textArea]}
          value={notas}
          onChangeText={setNotas}
          placeholder="Información adicional relevante para la consulta..."
          placeholderTextColor="#8A9A98"
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          maxLength={500}
        />
      </View>

      {/* BOTÓN GUARDAR */}
      <Pressable
        style={({ pressed }) => [
          styles.botonCrear,
          pressed && styles.botonPresionado,
          guardando && styles.botonDeshabilitado,
        ]}
        onPress={crearCita}
        disabled={guardando}
      >
        {guardando ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <View style={styles.botonCrearContent}>
            <FontAwesome
              name="plus-circle"
              size={16}
              color="#FFFFFF"
              style={{ marginRight: 8 }}
            />
            <Text style={styles.textoBoton}>
              Guardar y Sincronizar Cita
            </Text>
          </View>
        )}
      </Pressable>

      {/* BOTÓN CANCELAR */}
      <Pressable
        style={styles.botonCancelar}
        onPress={() => router.back()}
        disabled={guardando}
      >
        <Text style={styles.textoCancelar}>
          Cancelar
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const createStyles = (c: Theme, compacto: boolean) => {
  const isDark = c.mode === "dark";

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: c.bg,
    },

    contenido: {
      paddingHorizontal: compacto ? 14 : 24,
      paddingTop: compacto ? 18 : 24,
      paddingBottom: 40,
      maxWidth: 760,
      width: "100%",
      alignSelf: "center",
    },

    cargando: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: c.bg,
    },

    textoCargando: {
      marginTop: 12,
      color: c.text,
      fontSize: 14,
      fontWeight: "600",
    },

    encabezado: {
      flexDirection: "row",
      alignItems: "flex-start",
      marginBottom: 22,
      width: "100%",
    },

    encabezadoTexto: {
      flex: 1,
      minWidth: 0,
    },

    botonRegresar: {
      width: 42,
      height: 42,
      flexShrink: 0,
      borderRadius: 12,
      backgroundColor: c.card,
      justifyContent: "center",
      alignItems: "center",
      marginRight: 12,
      borderWidth: 1,
      borderColor: c.border,
    },

    titulo: {
      fontSize: compacto ? 23 : 26,
      fontWeight: "900",
      color: c.text,
      flexWrap: "wrap",
    },

    subtitulo: {
      marginTop: 4,
      fontSize: compacto ? 12 : 13,
      color: c.text,
      opacity: 0.7,
      lineHeight: 19,
      flexWrap: "wrap",
    },

    syncCard: {
      flexDirection: "row",
      backgroundColor: isDark
        ? "rgba(8,191,164,0.18)"
        : "#E2F4F0",
      borderRadius: 14,
      padding: compacto ? 13 : 16,
      borderWidth: 1,
      borderColor: isDark ? "#286C63" : "#BDE2D9",
      marginBottom: 24,
      alignItems: "flex-start",
      width: "100%",
    },

    syncIcon: {
      marginRight: 10,
      marginTop: 2,
      flexShrink: 0,
    },

    syncTextContainer: {
      flex: 1,
      minWidth: 0,
    },

    syncTitle: {
      fontSize: 13,
      fontWeight: "800",
      color: c.primary,
      marginBottom: 4,
    },

    syncDescription: {
      fontSize: 12,
      color: isDark ? c.text : "#3F645E",
      lineHeight: 18,
      flexWrap: "wrap",
    },

    seccion: {
      marginBottom: 20,
      width: "100%",
      minWidth: 0,
    },

    labelRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 8,
      flexWrap: "wrap",
    },

    labelIcon: {
      marginRight: 7,
      flexShrink: 0,
    },

    etiqueta: {
      fontSize: 13,
      fontWeight: "700",
      color: c.text,
      flexShrink: 1,
    },

    etiquetaAccion: {
      marginTop: 12,
      marginBottom: 8,
    },

    selector: {
      minHeight: 48,
      width: "100%",
      backgroundColor: c.card,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },

    inputError: {
      borderColor: "#D32F2F",
      backgroundColor: isDark
        ? "rgba(211,47,47,0.10)"
        : "#FFF8F8",
    },

    errorTexto: {
      marginTop: 6,
      color: "#D32F2F",
      fontSize: 12,
      fontWeight: "600",
      lineHeight: 17,
      flexWrap: "wrap",
    },

    textoSelector: {
      color: c.text,
      fontSize: 14,
      fontWeight: "600",
      flex: 1,
      minWidth: 0,
    },

    placeholder: {
      color: "#8A9A98",
      fontSize: 14,
      flex: 1,
      minWidth: 0,
    },

    lista: {
      marginTop: 6,
      backgroundColor: c.card,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 12,
      overflow: "hidden",
      width: "100%",
    },

    opcion: {
      padding: 14,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },

    opcionNombre: {
      fontSize: 14,
      fontWeight: "700",
      color: c.text,
    },

    opcionDetalle: {
      marginTop: 3,
      fontSize: 12,
      color: c.text,
      opacity: 0.7,
    },

    listaVacia: {
      padding: 16,
      color: c.text,
      textAlign: "center",
      fontSize: 13,
    },

    input: {
      minHeight: 48,
      width: "100%",
      backgroundColor: c.card,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: Platform.OS === "web" ? 12 : 10,
      fontSize: 14,
      color: c.text,
      ...(Platform.OS === "web"
        ? ({ outlineStyle: "none" } as any)
        : {}),
    },

    controlCompleto: {
      width: "100%",
      minWidth: 0,
    },

    ayuda: {
      marginTop: 5,
      fontSize: 12,
      color: c.text,
      opacity: 0.65,
      lineHeight: 17,
    },

    // En móvil los horarios se apilan.
    // En tablet y escritorio se muestran en dos columnas.
    fila: {
      flexDirection: compacto ? "column" : "row",
      flexWrap: "wrap",
      gap: compacto ? 16 : 14,
      marginBottom: 20,
      width: "100%",
      alignItems: "flex-start",
    },

    campoMitad: {
      width: compacto ? "100%" : undefined,
      flex: compacto ? undefined : 1,
      minWidth: 0,
    },

    // El selector de hora ocupa todo el ancho de su columna.
    controlHora: {
      width: "100%",
      minWidth: 0,
      alignSelf: "stretch",
    },

    textArea: {
      minHeight: 100,
      paddingTop: 12,
      ...(Platform.OS === "web"
        ? ({ resize: "vertical" } as any)
        : {}),
    },

    botonCrear: {
      minHeight: 50,
      width: "100%",
      borderRadius: 13,
      backgroundColor: c.primary,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 12,
      marginTop: 8,
    },

    botonCrearContent: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      flexWrap: "wrap",
    },

    botonPresionado: {
      backgroundColor: "#1D6760",
    },

    botonDeshabilitado: {
      opacity: 0.65,
    },

    textoBoton: {
      color: "#FFFFFF",
      fontSize: compacto ? 13 : 15,
      fontWeight: "800",
      textAlign: "center",
      flexShrink: 1,
    },

    botonCancelar: {
      minHeight: 48,
      width: "100%",
      justifyContent: "center",
      alignItems: "center",
      marginTop: 8,
    },

    textoCancelar: {
      color: c.text,
      opacity: 0.75,
      fontSize: 14,
      fontWeight: "700",
    },

    deniedContainer: {
      flex: 1,
      backgroundColor: c.bg,
      justifyContent: "center",
      alignItems: "center",
      padding: compacto ? 16 : 24,
    },

    deniedCard: {
      width: "100%",
      maxWidth: 480,
      backgroundColor: c.card,
      borderRadius: 24,
      padding: compacto ? 22 : 32,
      alignItems: "center",
      borderWidth: 1,
      borderColor: c.border,
      ...sombra({
        color: "#000000",
        x: 0,
        y: 8,
        opacity: 0.06,
        radius: 16,
        elevation: 4,
      }),
    },

    deniedIconBox: {
      width: 68,
      height: 68,
      borderRadius: 34,
      backgroundColor: isDark
        ? "rgba(248,113,113,0.18)"
        : "#FFF5F5",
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
      textAlign: "center",
    },

    deniedSubtitle: {
      fontSize: 14,
      color: c.text,
      opacity: 0.7,
      textAlign: "center",
      lineHeight: 22,
      marginTop: 8,
      marginBottom: 26,
    },

    deniedButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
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

  const ex = StyleSheet.create({
    chips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 8,
      width: "100%",
    },

    chip: {
      maxWidth: "100%",
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: "#247F76",
      backgroundColor: c.card,
    },

    chipActivo: {
      backgroundColor: c.primary,
    },

    chipTexto: {
      fontSize: 12,
      fontWeight: "700",
      color: c.primary,
      flexShrink: 1,
    },

    chipTextoActivo: {
      color: "#FFFFFF",
    },

    ayuda: {
      fontSize: 12,
      color: c.text,
      opacity: 0.7,
      marginTop: 6,
      lineHeight: 18,
    },

    toggle: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginTop: 14,
      width: "100%",
      flexWrap: "wrap",
    },

    check: {
      width: 22,
      height: 22,
      borderRadius: 5,
      borderWidth: 2,
      borderColor: "#247F76",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },

    checkActivo: {
      backgroundColor: c.primary,
    },
  });

  return { styles, ex };
};
