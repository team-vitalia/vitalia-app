import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  Aviso,
  Boton,
  C,
  Campo,
  Cargando,
  ConfirmarModal,
  ModalBase,
  Opciones,
  PantallaC2,
  useAccesoC2,
  useC2Colors,
} from "../../components/c2/ui";
import ExpedienteVista from "../../components/ExpedienteVista";
import { usePlanFeatures } from "../../hooks/usePlanFeatures";
import { mensajeError } from "../../services/c2Service";
import {
  agregarAntecedente,
  agregarRegistro,
  asignarAlergia,
  crearAlergiaCatalogo,
  Expediente,
  getCatalogoAlergias,
  getDoctoresParaTransferir,
  getExpediente,
  quitarAlergia,
  transferirPaciente,
} from "../../services/clinicoService";

type Modal =
  | null
  | "alergia"
  | "antecedente"
  | "nota"
  | "transferir";

/** Expediente clínico de un paciente (médico). Edición: antecedentes, alergias, notas y transferencia. */
export default function ExpedienteDoctor() {
  const router = useRouter();
  const { pacienteId } = useLocalSearchParams<{ pacienteId: string }>();
  const { rolId } = useAccesoC2([1, 2, 5]);
  const { c: colores } = useC2Colors();
  const { isGratuito } = usePlanFeatures();
  const id = Number(pacienteId);
  const puedeEditar = rolId === 1 || rolId === 2;

  const [exp, setExp] = useState<Expediente | null>(null);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const [errorModal, setErrorModal] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [quitar, setQuitar] = useState<number | null>(null);

  const [alergia, setAlergia] = useState("");
  const [severidad, setSeveridad] = useState<"leve" | "moderada" | "grave">(
    "moderada",
  );
  const [diagnostico, setDiagnostico] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tratamiento, setTratamiento] = useState("");
  const [sangre, setSangre] = useState("");
  const [nota, setNota] = useState("");
  const [doctores, setDoctores] = useState<
    { id_PK: number; nombre: string; especialidad: string }[]
  >([]);
  const [busquedaDoctor, setBusquedaDoctor] = useState("");
  const [cargandoDoctores, setCargandoDoctores] = useState(false);
  const [destino, setDestino] = useState<number | null>(null);
  const [motivo, setMotivo] = useState("");
  const doctoresFiltrados = useMemo(() => {
    const normalizar = (texto: string) =>
      texto
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase();
    const busqueda = normalizar(busquedaDoctor.trim());

    if (!busqueda) return doctores;
    return doctores.filter((doctor) =>
      normalizar(`${doctor.nombre} ${doctor.especialidad}`).includes(busqueda),
    );
  }, [busquedaDoctor, doctores]);
  const doctorSeleccionado = doctores.find(
    (doctor) => doctor.id_PK === destino,
  );

  const cargar = useCallback(async () => {
    try {
      setExp(await getExpediente(id));
      setError("");
    } catch (e) {
      setError(mensajeError(e, "No se pudo cargar el expediente."));
    }
  }, [id]);

  useEffect(() => {
    if (id) cargar();
  }, [id, cargar]);

  const abrir = async (m: Modal) => {
    setErrorModal("");
    setModal(m);
    if (m === "transferir") {
      setBusquedaDoctor("");
      setDoctores([]);
      setDestino(null);
      setMotivo("");
      setCargandoDoctores(true);
      try {
        const lista = await getDoctoresParaTransferir();
        setDoctores(
          lista.map((d) => ({
            id_PK: d.id_PK,
            nombre: d.nombre,
            especialidad: d.especialidades[0]?.nombre ?? "",
          })),
        );
      } catch (e) {
        setErrorModal(
          mensajeError(e, "No se pudo cargar la lista de médicos."),
        );
      } finally {
        setCargandoDoctores(false);
      }
    }
  };

  const ejecutar = async (accion: () => Promise<string | void>) => {
    setEnviando(true);
    setErrorModal("");
    try {
      const mensaje = await accion();
      setExito(mensaje || "Cambios guardados.");
      setModal(null);
      await cargar();
    } catch (e) {
      setErrorModal(mensajeError(e));
    } finally {
      setEnviando(false);
    }
  };

  const guardarAlergia = () =>
    ejecutar(async () => {
      const nombre = alergia.trim();
      if (!nombre) throw new Error("Escribe el nombre de la alergia.");
      const catalogo = await getCatalogoAlergias();
      const existente = catalogo.find(
        (a) => a.nombre.toLowerCase() === nombre.toLowerCase(),
      );
      const alergiaId = existente
        ? existente.id_PK
        : (await crearAlergiaCatalogo(nombre)).id_PK;
      await asignarAlergia(id, alergiaId, severidad);
      setAlergia("");
      return "Alergia registrada.";
    });

  const guardarAntecedente = () =>
    ejecutar(async () => {
      if (
        !diagnostico.trim() &&
        !descripcion.trim() &&
        !tratamiento.trim() &&
        !sangre.trim()
      ) {
        throw new Error("Captura al menos un dato.");
      }
      await agregarAntecedente(id, {
        diagnostico: diagnostico.trim() || null,
        descripcion: descripcion.trim() || null,
        tratamiento: tratamiento.trim() || null,
        tipo_sangre: sangre.trim().toUpperCase() || null,
      });
      setDiagnostico("");
      setDescripcion("");
      setTratamiento("");
      setSangre("");
      return "Antecedente registrado.";
    });

  const guardarNota = () =>
    ejecutar(async () => {
      if (!nota.trim()) throw new Error("Escribe la nota.");
      await agregarRegistro(id, nota.trim(), "nota");
      setNota("");
      return "Nota agregada.";
    });

  const transferir = () =>
    ejecutar(async () => {
      if (!destino) throw new Error("Selecciona el médico destino.");
      const r = await transferirPaciente(id, destino, motivo.trim());
      setDestino(null);
      setMotivo("");
      const conflictos = r.citas_con_conflicto.length
        ? ` ${r.citas_con_conflicto.length} cita(s) se empalman con la agenda del nuevo médico; recepción debe reprogramarlas.`
        : "";
      return `Paciente transferido. Citas reasignadas: ${r.citas_reasignadas}.${conflictos}`;
    });

  const confirmarQuitar = async () => {
    if (quitar === null) return;
    setEnviando(true);
    try {
      await quitarAlergia(id, quitar);
      setExito("Alergia eliminada del expediente.");
      setQuitar(null);
      await cargar();
    } catch (e) {
      setError(mensajeError(e));
      setQuitar(null);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PantallaC2 titulo="Expediente clínico" roles={[1, 2, 5]}>
      {!!error && <Aviso tipo="error" texto={error} />}
      {!!exito && <Aviso tipo="ok" texto={exito} />}
      {!exp && !error ? (
        <Cargando mensaje="Consultando el expediente clínico y sus antecedentes…" />
      ) : (
        exp && (
          <>
            <ExpedienteVista
              exp={exp}
              onQuitarAlergia={puedeEditar ? setQuitar : undefined}
              accionesAlergias={
                puedeEditar && (
                  <Boton
                    pequeno
                    variante="secundario"
                    texto="Agregar"
                    onPress={() => abrir("alergia")}
                  />
                )
              }
              accionesAntecedentes={
                puedeEditar && (
                  <Boton
                    pequeno
                    variante="secundario"
                    texto="Agregar"
                    onPress={() => abrir("antecedente")}
                  />
                )
              }
              accionesNotas={
                puedeEditar && (
                  <Boton
                    pequeno
                    variante="secundario"
                    texto="Agregar"
                    onPress={() => abrir("nota")}
                  />
                )
              }
            />
            {rolId === 2 && (
              <View style={s.accionesExpediente}>
                {!isGratuito && (
                  <Boton
                    texto="Transferir paciente a otro médico"
                    variante="secundario"
                    onPress={() => abrir("transferir")}
                  />
                )}
                <Boton
                  texto="Volver a mis pacientes"
                  variante="secundario"
                  onPress={() => router.replace("/doctor/pacientes")}
                />
              </View>
            )}
          </>
        )
      )}

      <ModalBase
        visible={modal === "alergia"}
        titulo="Agregar alergia"
        onClose={() => setModal(null)}
        anchoMaximo={440}
      >
        {!!errorModal && <Aviso tipo="error" texto={errorModal} />}
        <Campo
          etiqueta="Alergia"
          value={alergia}
          onChangeText={setAlergia}
          placeholder="Ej. Penicilina"
        />
        <Opciones
          valor={severidad}
          onChange={setSeveridad}
          opciones={[
            { valor: "leve", etiqueta: "Leve" },
            { valor: "moderada", etiqueta: "Moderada" },
            { valor: "grave", etiqueta: "Grave" },
          ]}
        />
        <View style={{ height: 12 }} />
        <Boton texto="Guardar" onPress={guardarAlergia} cargando={enviando} />
      </ModalBase>

      <ModalBase
        visible={modal === "antecedente"}
        titulo="Agregar antecedente"
        onClose={() => setModal(null)}
        anchoMaximo={560}
      >
        {!!errorModal && <Aviso tipo="error" texto={errorModal} />}
        <Text style={s.ayuda}>
          Registra al menos un dato clínico. Los campos que no conozcas pueden
          quedar vacíos.
        </Text>
        <View style={s.filaAntecedente}>
          <Campo
            etiqueta="Diagnóstico"
            value={diagnostico}
            onChangeText={setDiagnostico}
            placeholder="Ej. Hipertensión arterial"
          />
          <Campo
            etiqueta="Tipo de sangre"
            value={sangre}
            onChangeText={setSangre}
            placeholder="Ej. O+"
          />
        </View>
        <Campo
          etiqueta="Descripción"
          value={descripcion}
          onChangeText={setDescripcion}
          placeholder="Detalles clínicos relevantes"
          multiline
        />
        <Campo
          etiqueta="Tratamiento"
          value={tratamiento}
          onChangeText={setTratamiento}
          placeholder="Tratamiento o indicaciones previas"
          multiline
        />
        <Boton
          texto="Guardar antecedente"
          onPress={guardarAntecedente}
          cargando={enviando}
        />
      </ModalBase>

      <ModalBase
        visible={modal === "nota"}
        titulo="Nueva nota"
        onClose={() => setModal(null)}
      >
        {!!errorModal && <Aviso tipo="error" texto={errorModal} />}
        <Campo etiqueta="Nota" value={nota} onChangeText={setNota} multiline />
        <Boton texto="Guardar" onPress={guardarNota} cargando={enviando} />
      </ModalBase>

      <ModalBase
        visible={modal === "transferir"}
        titulo="Transferir paciente"
        onClose={() => setModal(null)}
        anchoMaximo={600}
      >
        <View style={s.transferenciaContenido}>
          {!!errorModal && <Aviso tipo="error" texto={errorModal} />}
          <View
            style={[
              s.transferenciaIntro,
              { backgroundColor: colores.activeBg, borderColor: colores.border },
            ]}
          >
            <View
              style={[
                s.transferenciaIcono,
                { backgroundColor: colores.card },
              ]}
            >
              <Ionicons name="people-outline" size={19} color={colores.primary} />
            </View>
            <View style={s.transferenciaIntroTexto}>
              <Text style={[s.transferenciaIntroTitulo, { color: colores.text }]}>
                Elige el médico receptor
              </Text>
              <Text
                style={[
                  s.transferenciaIntroDetalle,
                  { color: colores.muted },
                ]}
              >
                El expediente y las citas futuras pasarán a su agenda.
              </Text>
            </View>
          </View>

          <View style={s.transferenciaSeccion}>
            <Campo
              etiqueta="Buscar médico"
              value={busquedaDoctor}
              onChangeText={setBusquedaDoctor}
              placeholder="Nombre o especialidad"
              contenedorStyle={s.transferenciaCampo}
            />
          </View>

          <View style={s.transferenciaSeccion}>
            <View style={s.doctoresCabecera}>
              <Text style={[s.transferenciaSeccionTitulo, { color: colores.text }]}>
                Médicos disponibles
              </Text>
              {!cargandoDoctores && !errorModal && (
                <View
                  style={[
                    s.doctoresContadorPill,
                    { backgroundColor: colores.activeBg },
                  ]}
                >
                  <Text style={[s.doctoresContador, { color: colores.primary }]}>
                    {doctoresFiltrados.length}
                  </Text>
                </View>
              )}
            </View>

            {cargandoDoctores ? (
              <View
                style={[
                  s.doctoresEstado,
                  { backgroundColor: colores.activeBg, borderColor: colores.border },
                ]}
              >
                <ActivityIndicator size="small" color={colores.primary} />
                <Text style={[s.transferenciaIntroDetalle, { color: colores.muted }]}>
                  Cargando médicos disponibles…
                </Text>
              </View>
            ) : errorModal ? null : doctoresFiltrados.length === 0 ? (
              <View
                style={[
                  s.doctoresEstado,
                  { backgroundColor: colores.activeBg, borderColor: colores.border },
                ]}
              >
                <Ionicons name="people-outline" size={20} color={colores.muted} />
                <Text
                  style={[
                    s.transferenciaIntroDetalle,
                    s.doctoresVacioTexto,
                    { color: colores.muted },
                  ]}
                >
                  {doctores.length === 0
                    ? "No hay médicos disponibles para transferir."
                    : "No se encontraron médicos con esa búsqueda."}
                </Text>
              </View>
            ) : (
              <View
                style={[
                  s.doctoresLista,
                  { borderColor: colores.border, backgroundColor: colores.bg },
                ]}
              >
                <ScrollView
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator
                  style={s.doctoresScroll}
                  contentContainerStyle={s.doctoresContenido}
                >
                  {doctoresFiltrados.map((doctor) => {
                    const seleccionado = destino === doctor.id_PK;
                    const inicial = doctor.nombre.trim().charAt(0).toUpperCase();
                    return (
                      <Pressable
                        key={doctor.id_PK}
                        onPress={() => setDestino(doctor.id_PK)}
                        style={[
                          s.doctorCard,
                          {
                            backgroundColor: seleccionado
                              ? colores.activeBg
                              : colores.card,
                            borderColor: seleccionado
                              ? colores.primary
                              : colores.border,
                          },
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: seleccionado }}
                        accessibilityLabel={`${doctor.nombre}, ${doctor.especialidad || "Medicina general"}${seleccionado ? ", seleccionado" : ""}`}
                      >
                        <View
                          style={[
                            s.doctorInicial,
                            {
                              backgroundColor: seleccionado
                                ? colores.primary
                                : colores.activeBg,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              s.doctorInicialTexto,
                              { color: seleccionado ? "#FFFFFF" : colores.primary },
                            ]}
                          >
                            {inicial || "M"}
                          </Text>
                        </View>
                        <View style={s.doctorDatos}>
                          <Text style={[s.doctorNombre, { color: colores.text }]}>
                            {doctor.nombre}
                          </Text>
                          <Text
                            style={[s.doctorEspecialidad, { color: colores.muted }]}
                          >
                            {doctor.especialidad || "Medicina general"}
                          </Text>
                        </View>
                        <Ionicons
                          name={seleccionado ? "checkmark-circle" : "ellipse-outline"}
                          size={21}
                          color={seleccionado ? colores.primary : colores.muted}
                        />
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}
          </View>

          {doctorSeleccionado && (
            <View
              style={[
                s.destinoSeleccionado,
                {
                  backgroundColor: colores.activeBg,
                  borderColor: colores.border,
                },
              ]}
            >
              <Ionicons
                name="checkmark-circle"
                size={20}
                color={colores.primary}
              />
              <View style={s.doctorDatos}>
                <Text style={[s.destinoEtiqueta, { color: colores.muted }]}>
                  DESTINO SELECCIONADO
                </Text>
                <Text style={[s.doctorNombre, { color: colores.text }]}>
                  {doctorSeleccionado.nombre}
                </Text>
                <Text style={[s.doctorEspecialidad, { color: colores.muted }]}>
                  {doctorSeleccionado.especialidad || "Medicina general"}
                </Text>
              </View>
            </View>
          )}

          <View style={s.transferenciaSeccion}>
            <Campo
              etiqueta="Motivo (opcional)"
              value={motivo}
              onChangeText={setMotivo}
              placeholder="Añade un detalle para el médico receptor"
              multiline
              contenedorStyle={s.transferenciaCampoMotivo}
            />
          </View>

          <View style={s.transferenciaAcciones}>
            <View style={s.transferenciaAccion}>
              <Boton
                texto="Cancelar"
                variante="secundario"
                onPress={() => setModal(null)}
                deshabilitado={enviando}
              />
            </View>
            <View style={s.transferenciaAccion}>
              <Boton
                texto="Transferir paciente"
                onPress={transferir}
                cargando={enviando}
                deshabilitado={!destino || cargandoDoctores}
              />
            </View>
          </View>
        </View>
      </ModalBase>

      <ConfirmarModal
        visible={quitar !== null}
        titulo="Quitar alergia"
        mensaje="Se eliminará esta alergia del expediente del paciente."
        textoConfirmar="Quitar"
        cargando={enviando}
        onConfirmar={confirmarQuitar}
        onCancelar={() => setQuitar(null)}
      />
    </PantallaC2>
  );
}

const s = StyleSheet.create({
  accionesExpediente: {
    width: "100%",
    maxWidth: 920,
    alignSelf: "center",
    gap: 8,
  },
  transferenciaContenido: { gap: 14 },
  transferenciaSeccion: { gap: 6 },
  transferenciaSeccionTitulo: { fontSize: 13, fontWeight: "800" },
  transferenciaCampo: {
    flex: 0,
    minWidth: 0,
    width: "100%",
    marginBottom: 0,
  },
  transferenciaCampoMotivo: {
    flex: 0,
    minWidth: 0,
    width: "100%",
    marginBottom: 0,
  },
  filaAntecedente: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    alignItems: "flex-start",
  },
  ayuda: { fontSize: 12.5, color: C.texto2, marginBottom: 8 },
  transferenciaIntro: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 0,
  },
  transferenciaIcono: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  transferenciaIntroTexto: { flex: 1, minWidth: 0, gap: 3 },
  transferenciaIntroTitulo: { fontSize: 14, fontWeight: "800" },
  transferenciaIntroDetalle: { fontSize: 12, lineHeight: 18 },
  doctoresCabecera: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  doctoresContador: { fontSize: 12, fontWeight: "700" },
  doctoresContadorPill: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: 7,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  doctoresLista: {
    borderWidth: 1,
    borderRadius: 13,
    overflow: "hidden",
  },
  doctoresScroll: { flexGrow: 0, flexShrink: 1, maxHeight: 250 },
  doctoresContenido: { padding: 8, gap: 8 },
  doctorCard: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  doctorInicial: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  doctorInicialTexto: { fontSize: 16, fontWeight: "800" },
  doctorDatos: { flex: 1, minWidth: 0 },
  doctorNombre: { fontSize: 14, fontWeight: "700" },
  doctorEspecialidad: { fontSize: 12, marginTop: 3 },
  doctoresEstado: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderRadius: 12,
  },
  doctoresVacioTexto: { flex: 1, minWidth: 0 },
  destinoSeleccionado: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  destinoEtiqueta: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  transferenciaAcciones: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 2,
  },
  transferenciaAccion: { flexGrow: 1, flexBasis: 170, minWidth: 170 },
});
