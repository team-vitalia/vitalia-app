import { FontAwesome } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type KeyboardTypeOptions,
} from "react-native";

import { AsistenteIAModal } from "../../components/AsistenteIAModal";
import {
  Aviso,
  Boton,
  fechaValida,
  PantallaC2,
  Tarjeta,
  useC2Colors,
} from "../../components/c2/ui";
import SelectorFecha from "../../components/SelectorFecha";
import api from "../../services/api"; // Asegúrate de tener esto para cargar alergias
import { mensajeError } from "../../services/c2Service";
import { registrarConsulta } from "../../services/clinicoService";
import {
  formatearPresion,
  normalizarNumeroDecimal,
  soloDigitos,
} from "../../utils/consultaForm";

type CampoConsultaProps = {
  etiqueta: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  ayuda?: string;
  media?: boolean;
};

function CampoConsulta({
  etiqueta,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline = false,
  ayuda,
  media = false,
}: CampoConsultaProps) {
  const { c } = useC2Colors();

  return (
    <View style={[s.campo, media && s.campoMedio]}>
      <Text style={[s.campoEtiqueta, { color: c.muted }]}>{etiqueta}</Text>
      <TextInput
        accessibilityLabel={etiqueta}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        keyboardType={keyboardType}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        style={[
          s.input,
          {
            backgroundColor: c.card,
            borderColor: c.border,
            color: c.text,
          },
          multiline && s.inputMultiline,
        ]}
        autoCapitalize="none"
      />
      {!!ayuda && <Text style={[s.campoAyuda, { color: c.muted }]}>{ayuda}</Text>}
    </View>
  );
}

export default function RegistrarConsulta() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { c, isDark } = useC2Colors();
  const signosEnColumnas = width >= 720;
  const { citaId, pacienteId } = useLocalSearchParams<{
    citaId: string;
    pacienteId?: string;
  }>();

  const [diagnostico, setDiagnostico] = useState("");
  const [cie10, setCie10] = useState("");
  const [tratamiento, setTratamiento] = useState("");
  const [temp, setTemp] = useState("");
  const [presion, setPresion] = useState("");
  const [fc, setFc] = useState("");
  const [peso, setPeso] = useState("");
  const [talla, setTalla] = useState("");
  const [notas, setNotas] = useState("");
  const [proximaFecha, setProximaFecha] = useState("");
  const [error, setError] = useState("");
  const [guardada, setGuardada] = useState(false);
  const [enviando, setEnviando] = useState(false);

  // 👇 ESTADOS PARA EL ASISTENTE IA 👇
  const [modalIAVisible, setModalIAVisible] = useState(false);
  const [alergiasPaciente, setAlergiasPaciente] = useState<
    { nombre: string; severidad?: string }[]
  >([]);
  const [nombrePaciente, setNombrePaciente] = useState("Paciente");

  // Cargar datos del paciente para el modal de la IA
  useEffect(() => {
    if (pacienteId) {
      api
        .get(`/api/pacientes/${pacienteId}`)
        .then((res) => {
          setNombrePaciente(`${res.data.nombre} ${res.data.apellido}`);
          // Si el backend devuelve las alergias en el perfil del paciente:
          if (res.data.alergias) setAlergiasPaciente(res.data.alergias);
        })
        .catch(console.error);
    }
  }, [pacienteId]);

  const guardar = async () => {
    setError("");
    if (!diagnostico.trim() && !tratamiento.trim() && !notas.trim()) {
      return setError(
        "Captura al menos el diagnóstico, el tratamiento o las notas.",
      );
    }
    if (proximaFecha.trim() && !fechaValida(proximaFecha.trim())) {
      return setError("Selecciona una fecha válida para la próxima cita.");
    }

    const signos: Record<string, string | number> = {};
    if (temp.trim()) signos.temperatura_c = Number(temp);
    if (presion.trim()) signos.presion_arterial = presion.trim();
    if (fc.trim()) signos.frecuencia_cardiaca = Number(fc);
    if (peso.trim()) signos.peso_kg = Number(peso);
    if (talla.trim()) signos.talla_cm = Number(talla);

    setEnviando(true);
    try {
      await registrarConsulta({
        citaId: Number(citaId),
        diagnostico: diagnostico.trim(),
        tratamiento: tratamiento.trim(),
        notas: notas.trim(),
        codigoCie10: cie10.trim().toUpperCase(),
        signosVitales: signos,
        fechaProximaCita: proximaFecha.trim(),
      });
      setGuardada(true);
    } catch (e) {
      setError(mensajeError(e, "No se pudo registrar la consulta."));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PantallaC2
      titulo="Registrar consulta"
      subtitulo={`Cita #${citaId ?? ""}`}
      roles={[2]}
    >
      {!!error && <Aviso tipo="error" texto={error} />}
      {guardada ? (
        <Tarjeta style={{ gap: 10 }}>
          <Aviso
            tipo="ok"
            texto="Consulta registrada y cita marcada como completada."
          />
          {!!pacienteId && (
            <Boton
              texto="Crear receta"
              onPress={() =>
                router.replace({
                  pathname: "/doctor/receta",
                  params: { pacienteId, citaId },
                })
              }
            />
          )}
          {!!pacienteId && (
            <Boton
              texto="Ver expediente"
              variante="secundario"
              onPress={() =>
                router.replace({
                  pathname: "/doctor/expediente",
                  params: { pacienteId },
                })
              }
            />
          )}
          <Boton
            texto="Volver a mis consultas"
            variante="secundario"
            onPress={() => router.replace("/doctor/consultas")}
          />
        </Tarjeta>
      ) : (
        <Tarjeta style={s.formulario}>
          <Pressable
            style={[s.asistenteBoton, { backgroundColor: c.primary }]}
            onPress={() => setModalIAVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Sugerir diagnóstico con asistente de inteligencia artificial"
          >
            <FontAwesome
              name="magic"
              size={16}
              color="#FFF"
              style={{ marginRight: 8 }}
            />
            <Text
              style={[
                s.asistenteBotonTexto,
                { color: isDark ? "#121212" : "#FFF" },
              ]}
            >
              Sugerir Diagnóstico con Asistente IA
            </Text>
          </Pressable>

          <Text style={[s.seccionTitulo, { color: c.text }]}>
            Diagnóstico y tratamiento
          </Text>
          <View style={s.campoColumna}>
            <CampoConsulta
              etiqueta="Diagnóstico"
              value={diagnostico}
              onChangeText={setDiagnostico}
              multiline
            />
            <CampoConsulta
              etiqueta="Código CIE-10 (opcional)"
              value={cie10}
              onChangeText={setCie10}
              placeholder="Ej. J02.9"
            />
            <CampoConsulta
              etiqueta="Tratamiento / indicaciones"
              value={tratamiento}
              onChangeText={setTratamiento}
              multiline
            />
          </View>

          <Text style={[s.seccionTitulo, { color: c.text }]}>
            Signos vitales
          </Text>
          <View style={s.signosGrid}>
            <CampoConsulta
              etiqueta="Temp. (°C)"
              value={temp}
              onChangeText={(value) => setTemp(normalizarNumeroDecimal(value))}
              keyboardType="decimal-pad"
              media={signosEnColumnas}
            />
            <CampoConsulta
              etiqueta="Presión"
              value={presion}
              onChangeText={(value) => setPresion(formatearPresion(value))}
              placeholder="120/80"
              keyboardType="numeric"
              media={signosEnColumnas}
            />
            <CampoConsulta
              etiqueta="Frec. cardiaca"
              value={fc}
              onChangeText={(value) => setFc(soloDigitos(value))}
              keyboardType="numeric"
              media={signosEnColumnas}
            />
            <CampoConsulta
              etiqueta="Peso (kg)"
              value={peso}
              onChangeText={(value) => setPeso(normalizarNumeroDecimal(value))}
              keyboardType="decimal-pad"
              media={signosEnColumnas}
            />
            <CampoConsulta
              etiqueta="Talla (cm)"
              value={talla}
              onChangeText={(value) => setTalla(normalizarNumeroDecimal(value))}
              keyboardType="decimal-pad"
              media={signosEnColumnas}
            />
          </View>

          <Text style={[s.seccionTitulo, { color: c.text }]}>
            Notas y seguimiento
          </Text>
          <View style={s.campoColumna}>
            <CampoConsulta
              etiqueta="Notas internas"
              value={notas}
              onChangeText={setNotas}
              multiline
              ayuda="Solo las ve el personal clínico, no el paciente."
            />
            <View style={s.campoFechaHora}>
              <Text style={[s.campoEtiqueta, { color: c.muted }]}>
                Próxima cita sugerida (opcional)
              </Text>
              <SelectorFecha
                value={proximaFecha}
                onChange={setProximaFecha}
                placeholder="Seleccionar fecha"
              />
            </View>
          </View>

          <Boton
            texto="Guardar consulta"
            onPress={guardar}
            cargando={enviando}
          />
        </Tarjeta>
      )}

      {/* 👇 MODAL DE LA IA INTEGRADO AQUÍ 👇 */}
      <AsistenteIAModal
        visible={modalIAVisible}
        onClose={() => setModalIAVisible(false)}
        citaId={Number(citaId)}
        motivoInicial={notas} // Usamos las notas o el motivo de la cita
        pacienteNombre={nombrePaciente}
        alergiasRegistradas={alergiasPaciente}
        onAplicarDiagnostico={(diag, trat) => {
          setDiagnostico(diag);
          setTratamiento(trat);
          setModalIAVisible(false);
        }}
      />
    </PantallaC2>
  );
}

const s = StyleSheet.create({
  formulario: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    gap: 12,
  },
  asistenteBoton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    minHeight: 48,
  },
  asistenteBotonTexto: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "800",
    flex: 1,
    flexShrink: 1,
    textAlign: "center",
  },
  seccionTitulo: {
    fontSize: 15,
    fontWeight: "800",
    marginTop: 4,
  },
  campoColumna: {
    width: "100%",
    gap: 12,
  },
  signosGrid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  campo: {
    width: "100%",
  },
  campoFechaHora: {
    width: "100%",
  },
  campoMedio: {
    width: "48%",
  },
  campoEtiqueta: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
  },
  input: {
    width: "100%",
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  inputMultiline: {
    minHeight: 110,
    textAlignVertical: "top",
  },
  campoAyuda: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 6,
  },
});
