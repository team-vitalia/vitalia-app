import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import {
  Aviso, Boton, C, Campo, Cargando, ConfirmarModal, Etiqueta, fechaValida,
  ModalBase, PantallaC2, soloFecha, Tarjeta, Tono, useC2Colors, Vacio,
} from "../../components/c2/ui";
import SelectorFecha from "../../components/SelectorFecha";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import { mensajeError } from "../../services/c2Service";
import {
  agregarAEspera, cambiarEstadoEspera, EntradaEspera, listarEspera, notificarEspera, Prioridad, quitarDeEspera,
} from "../../services/clinicoService";
import type { Theme } from "../../theme/theme";

const TONO_PRIORIDAD: Record<Prioridad, Tono> = { normal: "neutral", alta: "warn", urgente: "danger" };

type Persona = { id_PK: number; nombre: string; apellido?: string };

/** Lista de espera de citas (pacientes que esperan un horario). No confundir con la cola de turnos del día. */
export default function EsperaCitas() {
  const { token } = useAuth();
  const { c: theme, isDark } = useC2Colors();
  const { width } = useWindowDimensions();
  const compacto = width < 640;
  const form = useMemo(() => createFormStyles(theme, isDark), [theme, isDark]);
  const [lista, setLista] = useState<EntradaEspera[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  const [modal, setModal] = useState<"agregar" | "asignar" | null>(null);
  const [errorModal, setErrorModal] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [pacientes, setPacientes] = useState<Persona[]>([]);
  const [doctores, setDoctores] = useState<Persona[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [busquedaDoctor, setBusquedaDoctor] = useState("");
  const [pacienteId, setPacienteId] = useState<number | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [prioridad, setPrioridad] = useState<Prioridad>("normal");
  const [fecha, setFecha] = useState("");
  const [motivo, setMotivo] = useState("");
  const [objetivo, setObjetivo] = useState<EntradaEspera | null>(null);
  const [citaId, setCitaId] = useState("");
  const [quitar, setQuitar] = useState<EntradaEspera | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setLista(await listarEspera());
      setError("");
    } catch (e) {
      setError(mensajeError(e, "No se pudo cargar la lista de espera."));
    } finally {
      setCargando(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));

  useEffect(() => {
    if (!token) return;
    Promise.all([api.get("/api/pacientes/"), api.get("/api/doctores/")])
      .then(([p, d]) => (setPacientes(p.data), setDoctores(d.data)))
      .catch(() => undefined);
  }, [token]);

  const coincidencias = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    if (t.length < 2) return [];
    return pacientes.filter((p) => `${p.nombre} ${p.apellido ?? ""}`.toLowerCase().includes(t)).slice(0, 6);
  }, [busqueda, pacientes]);

  const coincidenciasDoctor = useMemo(() => {
    const texto = busquedaDoctor.trim().toLowerCase();
    if (texto.length < 2) return [];
    return doctores
      .filter((doctor) =>
        `${doctor.nombre} ${doctor.apellido ?? ""}`.toLowerCase().includes(texto)
      )
      .slice(0, 6);
  }, [busquedaDoctor, doctores]);

  const nombrePaciente = pacientes.find((p) => p.id_PK === pacienteId);
  const nombreDoctor = doctores.find((d) => d.id_PK === doctorId);

  /** Ejecuta una acción; devuelve true si salió bien (para limpiar formularios solo entonces). */
  const accion = async (fn: () => Promise<unknown>, mensaje: string, cerrar = true): Promise<boolean> => {
    setEnviando(true);
    setErrorModal("");
    try {
      await fn();
      setExito(mensaje);
      setError("");
      if (cerrar) setModal(null);
      await cargar();
      return true;
    } catch (e) {
      const m = mensajeError(e);
      if (cerrar) setErrorModal(m);
      else setError(m);
      return false;
    } finally {
      setEnviando(false);
    }
  };

  const agregar = () => {
    if (!pacienteId) return setErrorModal("Selecciona un paciente.");
    if (fecha.trim() && !fechaValida(fecha.trim())) return setErrorModal("La fecha debe tener formato AAAA-MM-DD.");
    accion(
      () => agregarAEspera({ pacienteId, doctorId, fechaDeseada: fecha.trim(), motivo: motivo.trim(), prioridad }),
      "Paciente agregado a la lista de espera."
    ).then((ok) => {
      if (!ok) return;
      setPacienteId(null); setBusqueda(""); setDoctorId(null); setMotivo(""); setFecha(""); setPrioridad("normal");
      setBusquedaDoctor("");
    });
  };

  const asignar = () => {
    if (!objetivo || !Number(citaId)) return setErrorModal("Escribe el ID de la cita creada.");
    accion(() => cambiarEstadoEspera(objetivo.id_PK, "asignada", Number(citaId)), "Cita asignada; el paciente salió de la lista.").then((ok) => ok && setCitaId(""));
  };

  return (
    <PantallaC2 titulo="Espera de citas" subtitulo="Pacientes que esperan que se libere un horario" roles={[1, 4, 5]}>
      {!!error && <Aviso tipo="error" texto={error} />}
      {!!exito && <Aviso tipo="ok" texto={exito} />}
      <Boton texto="Agregar paciente a la lista" onPress={() => { setErrorModal(""); setModal("agregar"); }} />

      {cargando && lista.length === 0 ? (
        <Cargando mensaje="Actualizando citas pendientes y disponibilidad de atención…" />
      ) : lista.length === 0 ? (
        <Vacio texto="No hay pacientes en espera." />
      ) : (
        lista.map((e) => (
          <Tarjeta key={e.id_PK} style={{ gap: 6 }}>
            <View style={s.cabecera}>
              <Text style={s.titulo}>#{e.posicion} · {e.paciente ?? `Paciente ${e.paciente_id_FK}`}</Text>
              <Etiqueta texto={e.prioridad} tono={TONO_PRIORIDAD[e.prioridad]} />
            </View>
            <Text style={s.sub}>
              {e.doctor ? `Dr. ${e.doctor}` : "Cualquier doctor"}
              {e.fecha_deseada ? ` · desde ${soloFecha(e.fecha_deseada)}` : ""}
              {e.estado === "notificado" ? " · ya notificado" : ""}
            </Text>
            {!!e.motivo && <Text style={s.sub}>{e.motivo}</Text>}
            <View style={s.botones}>
              <Boton pequeno variante="secundario" texto="Avisar" onPress={() => accion(() => notificarEspera(e.id_PK), "Se avisó al paciente.", false)} />
              <Boton pequeno texto="Asignar cita" onPress={() => { setObjetivo(e); setErrorModal(""); setModal("asignar"); }} />
              <Boton pequeno variante="peligro" texto="Quitar" onPress={() => setQuitar(e)} />
            </View>
          </Tarjeta>
        ))
      )}

      <ModalBase visible={modal === "agregar"} titulo="Agregar a lista de espera" onClose={() => setModal(null)}>
        {!!errorModal && <Aviso tipo="error" texto={errorModal} />}
        <View style={[form.intro, { backgroundColor: isDark ? "rgba(8,191,164,0.12)" : "#EAF7F4" }]}>
          <View style={[form.introIcon, { backgroundColor: isDark ? "rgba(8,191,164,0.2)" : "#D7F0EA" }]}>
            <Ionicons name="person-add-outline" size={20} color={theme.primary} />
          </View>
          <View style={form.introCopy}>
            <Text style={[form.introTitle, { color: theme.text }]}>Registra una solicitud de horario</Text>
            <Text style={[form.introText, { color: theme.muted }]}>
              Selecciona al paciente y agrega sus preferencias de atención.
            </Text>
          </View>
        </View>

        <View style={form.section}>
          <Text style={[form.sectionTitle, { color: theme.text }]}>Paciente</Text>
        {nombrePaciente ? (
          <View style={form.selectedCard}>
            <View style={[form.personIcon, { backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0" }]}>
              <Ionicons name="person-outline" size={19} color={theme.primary} />
            </View>
            <View style={form.selectedCopy}>
              <Text style={[form.selectedLabel, { color: theme.muted }]}>Paciente seleccionado</Text>
              <Text style={[form.selectedName, { color: theme.text }]} numberOfLines={2}>
                {nombrePaciente.nombre} {nombrePaciente.apellido}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => { setPacienteId(null); setBusqueda(""); }}
              style={form.changeButton}
            >
              <Text style={[form.changeButtonText, { color: theme.primary }]}>Cambiar</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Campo
              etiqueta="Buscar paciente"
              value={busqueda}
              onChangeText={setBusqueda}
              placeholder="Escribe nombre o apellido"
              ayuda="Ingresa al menos 2 letras para ver coincidencias."
            />
            {coincidencias.length > 0 && (
              <View style={form.results}>
                {coincidencias.map((p) => (
                  <Pressable
                    key={p.id_PK}
                    accessibilityRole="button"
                    onPress={() => { setPacienteId(p.id_PK); setBusqueda(""); }}
                    style={form.resultRow}
                  >
                    <View style={[form.resultIcon, { backgroundColor: isDark ? "rgba(8,191,164,0.14)" : "#EAF7F4" }]}>
                      <Ionicons name="person-outline" size={16} color={theme.primary} />
                    </View>
                    <Text style={[form.resultText, { color: theme.text }]} numberOfLines={1}>
                      {p.nombre} {p.apellido}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={theme.muted} />
                  </Pressable>
                ))}
              </View>
            )}
            {busqueda.trim().length >= 2 && coincidencias.length === 0 && (
              <Text style={[form.emptyResults, { color: theme.muted }]}>
                No encontramos pacientes con ese nombre.
              </Text>
            )}
          </>
        )}
        </View>

        <View style={form.section}>
          <Text style={[form.sectionTitle, { color: theme.text }]}>Preferencia de atención</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: doctorId === null }}
            onPress={() => { setDoctorId(null); setBusquedaDoctor(""); }}
            style={[
              form.anyDoctorOption,
              { borderColor: doctorId === null ? theme.primary : theme.border },
              doctorId === null && { backgroundColor: isDark ? "rgba(8,191,164,0.12)" : "#F0FAF7" },
            ]}
          >
            <View style={[form.anyDoctorIcon, { backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0" }]}>
              <Ionicons name="people-outline" size={18} color={theme.primary} />
            </View>
            <View style={form.selectedCopy}>
              <Text style={[form.optionTitle, { color: theme.text }]}>Cualquier doctor</Text>
              <Text style={[form.optionHint, { color: theme.muted }]}>Sin preferencia de médico</Text>
            </View>
            {doctorId === null && <Ionicons name="checkmark-circle" size={20} color={theme.primary} />}
          </Pressable>

          {nombreDoctor ? (
            <View style={[form.selectedCard, form.doctorSelectedCard]}>
              <View style={[form.personIcon, { backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E2F4F0" }]}>
                <Ionicons name="medkit-outline" size={19} color={theme.primary} />
              </View>
              <View style={form.selectedCopy}>
                <Text style={[form.selectedLabel, { color: theme.muted }]}>Médico preferido</Text>
                <Text style={[form.selectedName, { color: theme.text }]} numberOfLines={2}>
                  {nombreDoctor.nombre} {nombreDoctor.apellido}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => { setDoctorId(null); setBusquedaDoctor(""); }}
                style={form.changeButton}
              >
                <Text style={[form.changeButtonText, { color: theme.primary }]}>Quitar</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Campo
                etiqueta="Buscar médico (opcional)"
                value={busquedaDoctor}
                onChangeText={setBusquedaDoctor}
                placeholder="Escribe nombre o apellido"
              />
              {coincidenciasDoctor.length > 0 && (
                <View style={form.results}>
                  {coincidenciasDoctor.map((doctor) => (
                    <Pressable
                      key={doctor.id_PK}
                      accessibilityRole="button"
                      onPress={() => { setDoctorId(doctor.id_PK); setBusquedaDoctor(""); }}
                      style={form.resultRow}
                    >
                      <View style={[form.resultIcon, { backgroundColor: isDark ? "rgba(8,191,164,0.14)" : "#EAF7F4" }]}>
                        <Ionicons name="medkit-outline" size={16} color={theme.primary} />
                      </View>
                      <Text style={[form.resultText, { color: theme.text }]} numberOfLines={1}>
                        {doctor.nombre} {doctor.apellido}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color={theme.muted} />
                    </Pressable>
                  ))}
                </View>
              )}
              {busquedaDoctor.trim().length >= 2 && coincidenciasDoctor.length === 0 && (
                <Text style={[form.emptyResults, { color: theme.muted }]}>
                  No encontramos médicos con ese nombre.
                </Text>
              )}
            </>
          )}
        </View>

        <View style={[form.detailRow, !compacto && form.detailRowWide]}>
          <View style={[form.dateField, !compacto && form.dateFieldWide]}>
            <Text style={[form.sectionTitle, { color: theme.text }]}>Fecha deseada (opcional)</Text>
            <SelectorFecha
              value={fecha}
              onChange={setFecha}
              placeholder="Seleccionar fecha"
            />
            <Text style={[form.fieldHint, { color: theme.muted }]}>Puedes dejarla sin seleccionar.</Text>
          </View>

          <View style={form.priorityField}>
            <Text style={[form.sectionTitle, { color: theme.text }]}>Prioridad</Text>
            <View style={form.priorityOptions}>
              {([
                { value: "normal", label: "Normal", icon: "remove-circle-outline" },
                { value: "alta", label: "Alta", icon: "arrow-up-circle-outline" },
                { value: "urgente", label: "Urgente", icon: "alert-circle-outline" },
              ] as const).map((option) => {
                const active = prioridad === option.value;
                const accent = option.value === "urgente" ? theme.error : option.value === "alta" ? theme.warning : theme.primary;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setPrioridad(option.value)}
                    style={[
                      form.priorityOption,
                      { borderColor: active ? accent : theme.border },
                      active && { backgroundColor: isDark ? "rgba(8,191,164,0.13)" : "#F1FAF8" },
                    ]}
                  >
                    <Ionicons name={option.icon} size={17} color={active ? accent : theme.muted} />
                    <Text style={[form.priorityText, { color: active ? accent : theme.muted }]}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <View style={form.section}>
          <Campo
            etiqueta="Motivo o comentario (opcional)"
            value={motivo}
            onChangeText={setMotivo}
            placeholder="Describe brevemente qué horario necesita."
            multiline
          />
        </View>

        <View style={form.submit}>
          <Boton texto="Agregar a lista de espera" onPress={agregar} cargando={enviando} />
        </View>
      </ModalBase>

      <ModalBase visible={modal === "asignar"} titulo="Asignar cita" onClose={() => setModal(null)}>
        {!!errorModal && <Aviso tipo="error" texto={errorModal} />}
        <Text style={s.sub}>Primero crea la cita en «Citas médicas» y escribe aquí su ID.</Text>
        <Campo etiqueta="ID de la cita" value={citaId} onChangeText={setCitaId} keyboardType="numeric" />
        <Boton texto="Confirmar" onPress={asignar} cargando={enviando} />
      </ModalBase>

      <ConfirmarModal
        visible={!!quitar}
        titulo="Quitar de la lista"
        mensaje={`¿Quitar a ${quitar?.paciente ?? "este paciente"} de la lista de espera?`}
        textoConfirmar="Quitar"
        cargando={enviando}
        onConfirmar={() => quitar && accion(() => quitarDeEspera(quitar.id_PK), "Paciente quitado de la lista.", false).then(() => setQuitar(null))}
        onCancelar={() => setQuitar(null)}
      />
    </PantallaC2>
  );
}

const s = StyleSheet.create({
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  titulo: { fontSize: 14.5, fontWeight: "800", color: C.titulo, flexShrink: 1 },
  sub: { fontSize: 12.5, color: C.texto2 },
  etiqueta: { fontSize: 12.5, fontWeight: "700", color: C.texto, marginTop: 10, marginBottom: 4 },
  botones: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 4 },
});

const createFormStyles = (theme: Theme, isDark: boolean) =>
  StyleSheet.create({
    intro: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 14,
      borderRadius: 15,
      marginBottom: 18,
    },
    introIcon: {
      width: 42,
      height: 42,
      borderRadius: 13,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    introCopy: {
      flex: 1,
      minWidth: 0,
      gap: 3,
    },
    introTitle: {
      fontSize: 14,
      fontWeight: "800",
    },
    introText: {
      fontSize: 12,
      lineHeight: 17,
    },
    section: {
      marginBottom: 18,
    },
    sectionTitle: {
      fontSize: 12,
      fontWeight: "800",
      marginBottom: 8,
    },
    selectedCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      minHeight: 68,
      padding: 11,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 13,
      backgroundColor: theme.card,
    },
    doctorSelectedCard: {
      marginTop: 10,
    },
    personIcon: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    selectedCopy: {
      flex: 1,
      minWidth: 0,
    },
    selectedLabel: {
      fontSize: 10,
      fontWeight: "700",
      marginBottom: 3,
    },
    selectedName: {
      fontSize: 13,
      fontWeight: "800",
    },
    changeButton: {
      paddingVertical: 8,
      paddingHorizontal: 9,
      borderRadius: 9,
      backgroundColor: isDark ? "rgba(8,191,164,0.12)" : "#EFF8F6",
    },
    changeButtonText: {
      fontSize: 11,
      fontWeight: "800",
    },
    results: {
      overflow: "hidden",
      marginTop: -4,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      backgroundColor: theme.card,
    },
    resultRow: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
    },
    resultIcon: {
      width: 30,
      height: 30,
      borderRadius: 9,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    resultText: {
      flex: 1,
      minWidth: 0,
      fontSize: 12.5,
      fontWeight: "700",
    },
    emptyResults: {
      fontSize: 12,
      paddingVertical: 8,
    },
    anyDoctorOption: {
      minHeight: 62,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 10,
      borderWidth: 1,
      borderRadius: 13,
      marginBottom: 12,
    },
    anyDoctorIcon: {
      width: 38,
      height: 38,
      borderRadius: 11,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    optionTitle: {
      fontSize: 12.5,
      fontWeight: "800",
    },
    optionHint: {
      fontSize: 11,
      marginTop: 2,
    },
    detailRow: {
      flexDirection: "column",
      gap: 12,
      marginBottom: 8,
    },
    detailRowWide: {
      flexDirection: "row",
      alignItems: "flex-start",
    },
    dateField: {
      minWidth: 0,
      marginBottom: 8,
    },
    dateFieldWide: {
      flex: 0.9,
      marginBottom: 0,
    },
    fieldHint: {
      fontSize: 10.5,
      marginTop: 5,
    },
    priorityField: {
      flex: 1.5,
      minWidth: 0,
    },
    priorityOptions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 7,
    },
    priorityOption: {
      flex: 1,
      minWidth: 74,
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      paddingHorizontal: 8,
      borderWidth: 1,
      borderRadius: 11,
    },
    priorityText: {
      fontSize: 11,
      fontWeight: "800",
    },
    submit: {
      marginTop: 4,
      marginBottom: 6,
    },
  });
