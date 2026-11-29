import { FontAwesome } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { AsistenteIAModal } from "../../components/AsistenteIAModal";
import { MejoraPlanModal } from "../../components/MejoraPlanModal";
import { useAppAlert } from "../../context/AppAlertContext";
import { useAuth } from "../../context/AuthContext";
import { usePlanFeatures } from "../../hooks/usePlanFeatures";
import { evaluarInteracciones } from "../../services/almacenService";
import api from "../../services/api";
import { mensajeError } from "../../services/c2Service";
import { crearReceta, RecetaCreada } from "../../services/clinicoService";
import { useTheme, type Theme } from "../../theme/theme";

interface Medicamento {
  id_PK: number;
  nombre: string;
  presentacion: string | null;
  requiere_receta: boolean | null;
  stock_actual: number;
}

interface ItemReceta {
  medicamento_id_FK: number;
  nombre_medicamento: string;
  dosis: string;
  frecuencia: string;
  duracion: string;
  cantidad: number;
  instrucciones: string;
  via_administracion: string;
}

export default function RecetaScreen() {
  const c = useTheme();
  const showAlert = useAppAlert();
  const styles = useMemo(() => createStyles(c), [c]);
  const {
    pacienteId,
    citaId,
    sugerenciaNombre,
    sugerenciaDosis,
    sugerenciaFrecuencia,
    sugerenciaDuracion,
  } = useLocalSearchParams();
  const idCita = Array.isArray(citaId) ? citaId[0] : citaId;
  const [modalIAVisible, setModalIAVisible] = useState(false);
  const { canUseAI } = usePlanFeatures();
  const tieneAccesoIA = canUseAI();
  const [modalMejoraVisible, setModalMejoraVisible] = useState(false);

  const { token } = useAuth();

  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState<Medicamento[]>([]);
  const [buscando, setBuscando] = useState(false);

  const [medicamentoSeleccionado, setMedicamentoSeleccionado] =
    useState<Medicamento | null>(null);

  // Estado para el formulario del medicamento
  const [dosis, setDosis] = useState("");
  const [frecuencia, setFrecuencia] = useState("");
  const [duracion, setDuracion] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [via, setVia] = useState("Oral");

  // 👇 NUEVO ESTADO PARA INDICACIONES 👇
  const [indicaciones, setIndicaciones] = useState("");

  const [items, setItems] = useState<ItemReceta[]>([]);
  const [guardando, setGuardando] = useState(false);

  type Interaccion = RecetaCreada["advertencias_interacciones"][number];
  const [interacciones, setInteracciones] = useState<Interaccion[]>([]);
  const [errorMsg, setErrorMsg] = useState("");
  const [requiereConfirmar, setRequiereConfirmar] = useState(false);
  const [resultado, setResultado] = useState<RecetaCreada | null>(null);

  useEffect(() => {
    setRequiereConfirmar(false);
    if (items.length < 2) {
      setInteracciones([]);
      return;
    }
    evaluarInteracciones(items.map((i) => i.medicamento_id_FK))
      .then((r) => setInteracciones(r?.detalles ?? []))
      .catch((error) => {
        console.error("Error al evaluar interacciones:", error);
        setInteracciones([]);
      });
  }, [items]);

  useEffect(() => {
    if (sugerenciaNombre && typeof sugerenciaNombre === "string") {
      setBusqueda(sugerenciaNombre);
      buscarMedicamentos(sugerenciaNombre);
    }
    if (sugerenciaDosis && typeof sugerenciaDosis === "string") {
      setDosis(sugerenciaDosis);
    }
    if (sugerenciaFrecuencia && typeof sugerenciaFrecuencia === "string") {
      setFrecuencia(sugerenciaFrecuencia);
    }
    if (sugerenciaDuracion && typeof sugerenciaDuracion === "string") {
      setDuracion(sugerenciaDuracion);
    }
  }, [
    sugerenciaNombre,
    sugerenciaDosis,
    sugerenciaFrecuencia,
    sugerenciaDuracion,
  ]);

  const buscarMedicamentos = async (texto: string) => {
    setBusqueda(texto);
    if (texto.length < 3) {
      setResultados([]);
      return;
    }
    setBuscando(true);
    try {
      const res = await api.get(`/api/medicamentos/?q=${texto}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setResultados(res.data);
    } catch (error) {
      console.log("Error buscando medicamentos", error);
    } finally {
      setBuscando(false);
    }
  };

  const agregarMedicamento = () => {
    if (!medicamentoSeleccionado) return;
    if (!dosis || !frecuencia || !duracion || !cantidad) {
      showAlert(
        "Faltan datos",
        "Por favor llena todos los campos del medicamento.",
        undefined,
        "warning"
      );
      return;
    }

    const nuevoItem: ItemReceta = {
      medicamento_id_FK: medicamentoSeleccionado.id_PK,
      nombre_medicamento: medicamentoSeleccionado.nombre,
      dosis,
      frecuencia,
      duracion,
      cantidad: parseInt(cantidad),
      instrucciones: "",
      via_administracion: via,
    };

    setItems([...items, nuevoItem]);

    setMedicamentoSeleccionado(null);
    setBusqueda("");
    setResultados([]);
    setDosis("");
    setFrecuencia("");
    setDuracion("");
    setCantidad("");
  };

  const guardarReceta = async (confirmarInteracciones = false) => {
    setErrorMsg("");
    if (items.length === 0) {
      setErrorMsg("Agrega al menos un medicamento a la receta.");
      return;
    }
    if (!citaId) {
      setErrorMsg(
        "Abre la receta desde el detalle de una cita para vincularla a la consulta.",
      );
      return;
    }

    setGuardando(true);
    try {
      // El backend busca o crea la consulta de la cita (ya no se usa un id fijo)
      const creada = await crearReceta({
        pacienteId: parseInt(pacienteId as string),
        citaId: parseInt(citaId as string),
        items: items.map(({ nombre_medicamento, ...resto }) => resto),
        confirmarInteracciones,
        indicacionesGenerales: indicaciones, // 👈 NUEVO CAMPO ENVIADO AL BACKEND
      });
      setResultado(creada);
    } catch (error: any) {
      const detalle = error?.response?.data?.detail;
      if (
        error?.response?.status === 409 &&
        detalle?.codigo === "INTERACCION_GRAVE"
      ) {
        setInteracciones(detalle.advertencias_interacciones ?? []);
        setRequiereConfirmar(true);
        setErrorMsg(
          "Se detectaron interacciones graves. Revisa los avisos y confirma si deseas continuar.",
        );
      } else {
        setErrorMsg(
          typeof detalle === "string"
            ? detalle
            : mensajeError(error, "No se pudo guardar la receta."),
        );
      }
    } finally {
      setGuardando(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => {
            if (typeof idCita === "string" && idCita) {
              router.replace({
                pathname: "/doctor/detalle-cita",
                params: { id: idCita },
              });
            } else if (router.canGoBack()) {
              router.back();
            } else {
              router.replace("/doctor/consultas");
            }
          }}
        >
          <FontAwesome
            name="arrow-left"
            size={13}
            color="#247F76"
            style={{ marginRight: 6 }}
          />
          <Text style={styles.backText}>Volver al Detalle</Text>
        </Pressable>

        {Boolean(citaId) && (
          <Pressable
            style={[
              styles.backButton,
              tieneAccesoIA
                ? {
                    backgroundColor: "#0F766E",
                    borderColor: "#115E59",
                    marginLeft: "auto",
                  }
                : {
                    backgroundColor: c.mode === "dark" ? "#2D3748" : "#EDF2F7",
                    borderColor: c.mode === "dark" ? "#4A5568" : "#CBD5E0",
                    marginLeft: "auto",
                  },
            ]}
            onPress={() => {
              if (tieneAccesoIA) {
                setModalIAVisible(true);
              } else {
                setModalMejoraVisible(true);
              }
            }}
          >
            <FontAwesome
              name={tieneAccesoIA ? "magic" : "lock"}
              size={13}
              color={
                tieneAccesoIA
                  ? "#FFF"
                  : c.mode === "dark"
                    ? "#A0AEC0"
                    : "#718096"
              }
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.backText,
                {
                  color: tieneAccesoIA
                    ? "#FFF"
                    : c.mode === "dark"
                      ? "#CBD5E0"
                      : "#4A5568",
                },
              ]}
            >
              Asistente IA
            </Text>
            {!tieneAccesoIA && (
              <View
                style={{
                  marginLeft: 6,
                  paddingHorizontal: 5,
                  paddingVertical: 1,
                  borderRadius: 4,
                  backgroundColor: "#D97706",
                }}
              >
                <Text style={{ fontSize: 9, fontWeight: "700", color: "#FFF" }}>
                  PRO
                </Text>
              </View>
            )}
          </Pressable>
        )}
      </View>

      {Boolean(sugerenciaNombre) && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: "#ECFDF5",
            borderColor: "#A7F3D0",
            borderWidth: 1,
            borderRadius: 10,
            padding: 12,
            marginBottom: 15,
            gap: 8,
          }}
        >
          <FontAwesome name="check-circle" size={16} color="#059669" />
          <Text
            style={{
              fontSize: 13,
              color: "#065F46",
              fontWeight: "700",
              flex: 1,
            }}
          >
            Sugerencia IA cargada: {String(sugerenciaNombre)} (
            {String(sugerenciaDosis || "")})
          </Text>
        </View>
      )}

      <Text style={styles.smallTitle}>MÓDULO MÉDICO</Text>
      <Text style={styles.title}>Crear Receta</Text>

      {/* BUSCADOR DE MEDICAMENTOS */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>1. Buscar Medicamento</Text>
        <View style={styles.searchContainer}>
          <FontAwesome
            name="search"
            size={14}
            color="#82938F"
            style={{ marginRight: 8 }}
          />
          <TextInput
            style={styles.searchInput}
            placeholder="Escribe el nombre (ej. Paracetamol)..."
            value={busqueda}
            onChangeText={buscarMedicamentos}
          />
        </View>

        {buscando && (
          <ActivityIndicator color="#247F76" style={{ marginTop: 10 }} />
        )}

        {resultados.length > 0 && !medicamentoSeleccionado && (
          <View style={styles.resultsContainer}>
            {resultados.map((med) => (
              <Pressable
                key={med.id_PK}
                style={styles.resultItem}
                onPress={() => setMedicamentoSeleccionado(med)}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    width: "100%",
                  }}
                >
                  <Text style={styles.resultText}>
                    {med.nombre} - {med.presentacion}
                  </Text>
                  <Text
                    style={{
                      fontWeight: "bold",
                      color: med.stock_actual > 0 ? "#247F76" : "#D65A5A",
                    }}
                  >
                    Stock: {med.stock_actual}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {/* FORMULARIO DE DOSIS (Aparece al seleccionar un medicamento) */}
      {medicamentoSeleccionado && (
        <View style={[styles.card, { borderColor: "#247F76", borderWidth: 2 }]}>
          <Text style={styles.cardTitle}>
            Agregando: {medicamentoSeleccionado.nombre}
          </Text>

          <Text style={styles.label}>Dosis (ej. 1 tableta)</Text>
          <TextInput
            style={styles.input}
            value={dosis}
            onChangeText={setDosis}
          />

          <Text style={styles.label}>Frecuencia (ej. Cada 8 horas)</Text>
          <TextInput
            style={styles.input}
            value={frecuencia}
            onChangeText={setFrecuencia}
          />

          <Text style={styles.label}>Duración (ej. 5 días)</Text>
          <TextInput
            style={styles.input}
            value={duracion}
            onChangeText={setDuracion}
          />

          <Text style={styles.label}>
            Cantidad total en piezas (ej. 15 tabletas)
          </Text>
          <TextInput
            style={styles.input}
            value={cantidad}
            onChangeText={setCantidad}
            keyboardType="numeric"
            placeholder="Ej. 15"
            placeholderTextColor="#A0AEC0"
          />
          <Text
            style={{
              fontSize: 11,
              color: c.muted,
              marginTop: 4,
              marginBottom: 10,
            }}
          >
            * El inventario se descontará en piezas individuales.
          </Text>

          <Text style={styles.label}>Vía de administración</Text>
          <TextInput style={styles.input} value={via} onChangeText={setVia} />

          <View style={styles.formActions}>
            <Pressable
              style={[styles.btn, styles.btnCancel]}
              onPress={() => setMedicamentoSeleccionado(null)}
            >
              <Text style={styles.btnTextCancel}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={[styles.btn, styles.btnSave]}
              onPress={agregarMedicamento}
            >
              <Text style={styles.btnTextSave}>Agregar a la Receta</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* LISTA DE MEDICAMENTOS AGREGADOS */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>2. Medicamentos en la Receta</Text>
        {items.length === 0 ? (
          <Text style={styles.emptyText}>
            Aún no has agregado medicamentos.
          </Text>
        ) : (
          items.map((item, index) => (
            <View key={index} style={styles.itemRow}>
              <FontAwesome
                name="medkit"
                size={16}
                color="#247F76"
                style={{ marginTop: 4, marginRight: 10 }}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.nombre_medicamento}</Text>
                <Text style={styles.itemDetail}>
                  {item.dosis} - {item.frecuencia} por {item.duracion}
                </Text>
                <Text style={styles.itemDetail}>
                  Cantidad: {item.cantidad} | Vía: {item.via_administracion}
                </Text>
              </View>
              <Pressable
                onPress={() => setItems(items.filter((_, i) => i !== index))}
              >
                <FontAwesome name="trash" size={16} color="#D65A5A" />
              </Pressable>
            </View>
          ))
        )}
      </View>

      {/* 👇 NUEVA TARJETA DE INDICACIONES GENERALES 👇 */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>3. Indicaciones Generales</Text>
        <Text style={{ fontSize: 12, color: c.muted, marginBottom: 10 }}>
          Ej. Reposo absoluto por 3 días, incapacidad, dieta, etc.
        </Text>
        <TextInput
          style={[styles.input, { height: 80, textAlignVertical: "top" }]}
          multiline
          numberOfLines={4}
          placeholder="Escribe las indicaciones, restricciones o incapacidades aquí..."
          value={indicaciones}
          onChangeText={setIndicaciones}
        />
      </View>

      {/* AVISOS DE INTERACCIONES */}
      {interacciones.length > 0 && !resultado && (
        <View
          style={{
            backgroundColor: "#FFF5F5",
            borderColor: "#D65A5A",
            borderWidth: 1,
            borderRadius: 10,
            padding: 12,
            marginBottom: 15,
            gap: 6,
          }}
        >
          <Text style={{ fontWeight: "800", color: "#B03A3A" }}>
            ⚠ Interacciones detectadas
          </Text>
          {interacciones.map((i, n) => (
            <Text key={n} style={{ fontSize: 13, color: "#7A2E2E" }}>
              {i.medicamento_1} + {i.medicamento_2} ({i.severidad}):{" "}
              {i.descripcion}
              {i.accion_requerida ? ` → ${i.accion_requerida}` : ""}
            </Text>
          ))}
        </View>
      )}

      {!!errorMsg && !resultado && (
        <Text style={{ color: "#B03A3A", fontWeight: "700", marginBottom: 10 }}>
          {errorMsg}
        </Text>
      )}

      {/* BOTÓN GUARDAR */}
      {items.length > 0 && !resultado && (
        <Pressable
          style={[
            styles.mainButton,
            requiereConfirmar && { backgroundColor: "#B03A3A" },
          ]}
          onPress={() => guardarReceta(requiereConfirmar)}
          disabled={guardando}
        >
          {guardando ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <Text style={styles.mainButtonText}>
              {requiereConfirmar
                ? "Confirmar y guardar de todos modos"
                : "Guardar Receta Médica"}
            </Text>
          )}
        </Pressable>
      )}

      {/* RESULTADO: receta creada */}
      {resultado && (
        <View
          style={[
            styles.card,
            { borderColor: "#247F76", borderWidth: 2, gap: 8 },
          ]}
        >
          <Text style={styles.cardTitle}>
            ✓ Receta #{resultado.id_PK} guardada
          </Text>
          {resultado.alertas_alergias.map((a, n) => (
            <Text
              key={n}
              style={{ fontSize: 13, color: "#B7791F", fontWeight: "700" }}
            >
              ⚠ {a.mensaje}
            </Text>
          ))}
          {resultado.advertencias_interacciones.length > 0 && (
            <Text style={{ fontSize: 13, color: "#B03A3A" }}>
              Se guardó con {resultado.advertencias_interacciones.length}{" "}
              interacción(es) confirmada(s) por ti.
            </Text>
          )}
          {resultado.hay_faltantes && (
            <Text style={{ fontSize: 13, color: "#B7791F", fontWeight: "700" }}>
              {resultado.mensaje_disponibilidad}
            </Text>
          )}
          {!resultado.hay_faltantes && (
            <Text style={{ fontSize: 13, color: "#247F76" }}>
              Medicamentos disponibles en almacén (si la clínica usa
              inventario).
            </Text>
          )}
          <Pressable
            style={styles.mainButton}
            onPress={() => router.replace("/doctor/consultas")}
          >
            <Text style={styles.mainButtonText}>Terminar</Text>
          </Pressable>
        </View>
      )}

      {Boolean(citaId) && (
        <>
          <AsistenteIAModal
            visible={modalIAVisible}
            onClose={() => setModalIAVisible(false)}
            citaId={Number(citaId)}
            onSeleccionarMedicamentoParaReceta={(med) => {
              setModalIAVisible(false);
              setBusqueda(med.nombre_generico);
              buscarMedicamentos(med.nombre_generico);
              setDosis(med.presentacion_dosis);
              setFrecuencia(med.frecuencia);
              setDuracion(med.duracion_dias);
            }}
          />
          <MejoraPlanModal
            visible={modalMejoraVisible}
            funcionBloqueada="Asistente Clínico IA"
            onClose={() => setModalMejoraVisible(false)}
          />
        </>
      )}
    </ScrollView>
  );
}

const createStyles = (c: Theme) => {
  const isDark = c.mode === "dark";
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.bg },
    content: {
      padding: 30,
      maxWidth: 800,
      width: "100%",
      alignSelf: "center",
      paddingBottom: 50,
    },
    header: { marginBottom: 16 },
    backButton: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      paddingVertical: 8,
      paddingHorizontal: 12,
      backgroundColor: c.card,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.border,
    },
    backText: { color: c.primary, fontSize: 13, fontWeight: "800" },
    smallTitle: {
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 2,
      color: c.primary,
      marginBottom: 5,
    },
    title: {
      fontSize: 30,
      fontWeight: "900",
      color: c.text,
      marginBottom: 20,
    },
    card: {
      backgroundColor: c.card,
      borderRadius: 16,
      padding: 20,
      borderWidth: 1,
      borderColor: c.border,
      marginBottom: 20,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: "800",
      color: c.text,
      marginBottom: 15,
    },
    searchContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: c.bg,
      borderRadius: 10,
      paddingHorizontal: 12,
      height: 45,
    },
    searchInput: { flex: 1, fontSize: 14, color: c.text },
    resultsContainer: {
      marginTop: 10,
      borderTopWidth: 1,
      borderTopColor: "#E8F0EE",
      paddingTop: 10,
    },
    resultItem: {
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: "#E8F0EE",
    },
    resultText: { fontSize: 14, color: c.text, fontWeight: "600" },
    label: {
      fontSize: 12,
      fontWeight: "700",
      color: c.text,
      marginBottom: 5,
      marginTop: 10,
    },
    input: {
      backgroundColor: "#F8FAFA",
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 10,
      padding: 12,
      fontSize: 14,
      color: c.text,
    },
    formActions: { flexDirection: "row", gap: 10, marginTop: 20 },
    btn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: "center",
    },
    btnCancel: {
      backgroundColor: isDark ? "rgba(248,113,113,0.18)" : "#FFF5F5",
    },
    btnSave: { backgroundColor: c.primary },
    btnTextCancel: { color: "#D65A5A", fontWeight: "800", fontSize: 13 },
    btnTextSave: { color: "#FFF", fontWeight: "800", fontSize: 13 },
    emptyText: { fontSize: 13, color: c.muted, fontStyle: "italic" },
    itemRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: "#E8F0EE",
    },
    itemName: { fontSize: 14, fontWeight: "800", color: c.text },
    itemDetail: { fontSize: 12, color: c.muted, marginTop: 2 },
    mainButton: {
      backgroundColor: c.primary,
      paddingVertical: 16,
      borderRadius: 12,
      alignItems: "center",
      marginTop: 10,
    },
    mainButtonText: { color: "#FFF", fontSize: 16, fontWeight: "800" },
  });
};
