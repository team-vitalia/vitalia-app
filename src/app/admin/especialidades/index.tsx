
import { useCallback, useEffect, useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, type Theme } from "../../../theme/theme";
import { useAppAlert } from "../../../context/AppAlertContext";
import {
    ActivityIndicator,
    Modal,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from "react-native";

import { useRouter } from "expo-router";
import { useAuth } from "../../../context/AuthContext";
import api from "../../../services/api";
import { sombra } from "../../../utils/sombra";

type Especialidad = {
    id_PK: number;
    nombre: string;
    descripcion: string | null;
    codigo: string | null;
    esta_activo: boolean;
};

type FormularioEspecialidad = {
    nombre: string;
    descripcion: string;
    codigo: string;
};

const FORMULARIO_VACIO: FormularioEspecialidad = {
    nombre: "",
    descripcion: "",
    codigo: "",
};


export default function EspecialidadesScreen() {
    const c = useTheme();
    const styles = useMemo(() => createStyles(c), [c]);
    const { width: windowWidth, height: windowHeight } = useWindowDimensions();
    const router = useRouter();
    const showAlert = useAppAlert();
    const { token } = useAuth();

    const [especialidades, setEspecialidades] = useState<Especialidad[]>([]);
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [especialidadEditar, setEspecialidadEditar] =
        useState<Especialidad | null>(null);
    const [formulario, setFormulario] =
        useState<FormularioEspecialidad>(FORMULARIO_VACIO);
    const [modalEliminar, setModalEliminar] = useState(false);
    const [especialidadEliminar, setEspecialidadEliminar] =
        useState<Especialidad | null>(null);
    const [eliminando, setEliminando] = useState(false);
    const [error, setError] = useState("");
    const [anchoPantalla, setAnchoPantalla] = useState(0);
    const [anchoLista, setAnchoLista] = useState(0);
    const compacto = anchoPantalla > 0 ? anchoPantalla < 640 : windowWidth < 640;
    const compactoModal = windowWidth < 640;
    const columnas = anchoLista >= 600 ? 2 : 1;
    const anchoTarjeta =
        anchoLista > 0
            ? (anchoLista - 14 * (columnas - 1)) / columnas
            : undefined;
    const mostrarAlerta = useCallback((
        titulo: string,
        mensaje: string,
        tipo: "exito" | "error" = "exito"
    ) => showAlert(titulo, mensaje, undefined, tipo === "error" ? "error" : "success"), [showAlert]);
    const cargarEspecialidades = useCallback(async () => {
        if (!token) {
            mostrarAlerta(
                "Sesión expirada",
                "Inicia sesión nuevamente.",
                "error"
            );
            return;
        }

        try {
            setCargando(true);
            setError("");

            const respuesta = await api.get("/api/especialidades/", {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            setEspecialidades(respuesta.data);
        } catch (e: any) {
            const mensaje =
                e?.response?.data?.detail ||
                "No se pudieron cargar las especialidades.";

            setError(mensaje);
        } finally {
            setCargando(false);
        }
    }, [token, mostrarAlerta]);

    useEffect(() => {
        cargarEspecialidades();
    }, [cargarEspecialidades]);

    const abrirNueva = () => {
        setEspecialidadEditar(null);
        setFormulario(FORMULARIO_VACIO);
        setModalVisible(true);
    };

    const abrirEdicion = (especialidad: Especialidad) => {
        setEspecialidadEditar(especialidad);
        setFormulario({
            nombre: especialidad.nombre,
            descripcion: especialidad.descripcion || "",
            codigo: especialidad.codigo || "",
        });
        setModalVisible(true);
    };

    const guardarEspecialidad = async () => {
        if (!token) {
            mostrarAlerta(
                "Sesión expirada",
                "Inicia sesión nuevamente.",
                "error"
            );
            return;
        }

        if (!formulario.nombre.trim()) {
            mostrarAlerta(
                "Dato obligatorio",
                "Escribe el nombre de la especialidad.",
                "error"
            );
            return;
        }

        const datos = {
            nombre: formulario.nombre.trim(),
            descripcion: formulario.descripcion.trim() || null,
            codigo: formulario.codigo.trim() || null,
        };

        try {
            setGuardando(true);

            const estabaEditando = Boolean(especialidadEditar);

            if (especialidadEditar) {
                await api.put(
                    `/api/especialidades/${especialidadEditar.id_PK}`,
                    datos,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    }
                );
            } else {
                await api.post("/api/especialidades/", datos, {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                });
            }

            setModalVisible(false);
            setFormulario(FORMULARIO_VACIO);
            setEspecialidadEditar(null);

            await cargarEspecialidades();

            mostrarAlerta(
                estabaEditando
                    ? "¡Especialidad actualizada!"
                    : "¡Especialidad creada!",
                estabaEditando
                    ? "Los cambios de la especialidad se guardaron correctamente."
                    : "La especialidad se registró correctamente.",
                "exito"
            );
        } catch (e: any) {
            mostrarAlerta(
                "No se pudo guardar",
                e?.response?.data?.detail ||
                    "Ocurrió un error al guardar la especialidad.",
                "error"
            );
        } finally {
            setGuardando(false);
        }
    };

    const eliminarEspecialidad = async (
        especialidad: Especialidad
    ) => {
        if (!token) {
            showAlert("Sesión", "Inicia sesión nuevamente.", undefined, "error");
            return;
        }

        try {
            const respuesta = await api.get(
                `/api/especialidades/${especialidad.id_PK}/doctores-asignados`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            // Revisa qué datos está recibiendo React
            console.log(
                "Respuesta de doctores asignados:",
                respuesta.data
            );

            const tieneDoctores =
                respuesta.data?.tiene_doctores === true;

            if (tieneDoctores) {
                showAlert(
                    "No se puede eliminar",
                    "Hay uno o más doctores con esta especialidad asignada. Primero debes asegurarte de que ningún doctor la tenga asignada.",
                    undefined,
                    "warning"
                );
                return;
            }

            // Solo permite confirmar si no hay doctores asignados
            setEspecialidadEliminar(especialidad);
            setModalEliminar(true);

        } catch (e: any) {
            console.error(
                "Error al verificar doctores:",
                e?.response?.data || e
            );

            showAlert(
                "Error",
                e?.response?.data?.detail ||
                    "No se pudo verificar si hay doctores asignados.",
                undefined,
                "error"
            );
        }
    };

    const confirmarEliminar = async () => {
        if (!token || !especialidadEliminar || eliminando) {
            return;
        }

        try {
            setEliminando(true);

            await api.delete(
                `/api/especialidades/${especialidadEliminar.id_PK}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            setModalEliminar(false);
            setEspecialidadEliminar(null);

            await cargarEspecialidades();

            mostrarAlerta(
                "¡Especialidad eliminada!",
                "La especialidad se eliminó correctamente.",
                "exito"
            );
        } catch (e: any) {
            const estado = e?.response?.status;
            const mensaje = e?.response?.data?.detail;

            if (estado === 409) {
                mostrarAlerta(
                    "No se puede eliminar",
                    mensaje ||
                        "Esta especialidad está asignada a uno o más doctores.",
                    "error"
                );
            } else {
                mostrarAlerta(
                    "Error",
                    mensaje || "No se pudo eliminar la especialidad.",
                    "error"
                );
            }
        } finally {
            setEliminando(false);
        }
    };

    const actualizarCampo = (
        campo: keyof FormularioEspecialidad,
        valor: string
    ) => {
        setFormulario((actual) => ({
            ...actual,
            [campo]: valor,
        }));
    };

    return (
        <ScrollView
            style={styles.pantalla}
            contentContainerStyle={[
                styles.contenido,
                compacto && styles.contenidoCompacto,
            ]}
            onLayout={(event) =>
                setAnchoPantalla(event.nativeEvent.layout.width)
            }
        >
            <TouchableOpacity
                style={styles.botonVolver}
                onPress={() => router.back()}
                activeOpacity={0.7}
            >
                <Text style={styles.textoVolver}>← Volver</Text>
            </TouchableOpacity>
            <View
                style={[
                    styles.encabezado,
                    compacto && styles.encabezadoCompacto,
                ]}
            >
                <View style={styles.encabezadoTexto}>
                    <Text style={styles.etiquetaSeccion}>
                        ADMINISTRACIÓN
                    </Text>

                    <Text
                        style={[
                            styles.titulo,
                            compacto && styles.tituloCompacto,
                        ]}
                    >
                        Especialidades
                    </Text>

                    <Text style={styles.subtitulo}>
                        Administra las especialidades médicas de VITALIA.
                    </Text>
                </View>

                <TouchableOpacity
                    style={[
                        styles.botonPrincipal,
                        compacto && styles.botonPrincipalCompacto,
                    ]}
                    onPress={abrirNueva}
                    activeOpacity={0.8}
                >
                    <Text style={styles.botonPrincipalTexto}>
                        + Agregar especialidad
                    </Text>
                </TouchableOpacity>
            </View>

            {cargando ? (
                <ActivityIndicator
                    size="large"
                    color="#2A8C82"
                    style={styles.carga}
                />
            ) : error ? (
                <View style={styles.estado}>
                    <Text style={styles.errorTexto}>{error}</Text>

                    <TouchableOpacity
                        style={styles.botonSecundario}
                        onPress={cargarEspecialidades}
                    >
                        <Text style={styles.botonSecundarioTexto}>
                            Reintentar
                        </Text>
                    </TouchableOpacity>
                </View>
            ) : especialidades.length === 0 ? (
                <View style={styles.estado}>
                    <Text style={styles.estadoTitulo}>
                        No hay especialidades registradas
                    </Text>
                    <Text style={styles.estadoTexto}>
                        Agrega una especialidad para comenzar.
                    </Text>
                </View>
            ) : (
                <View
                    style={styles.lista}
                    onLayout={(event) =>
                        setAnchoLista(event.nativeEvent.layout.width)
                    }
                >
                    {especialidades.map((especialidad) => (
                        <View
                            key={especialidad.id_PK}
                            style={[
                                styles.tarjeta,
                                {
                                    width: anchoTarjeta ?? "100%",
                                },
                            ]}
                        >
                            <View style={styles.tarjetaPrincipal}>
                                <View style={styles.tarjetaEncabezado}>
                                    <View style={styles.iconoEspecialidad}>
                                        <Ionicons
                                            name="medical-outline"
                                            size={22}
                                            color={c.primary}
                                        />
                                    </View>

                                    <View style={styles.detalles}>
                                        <Text style={styles.nombre}>
                                            {especialidad.nombre}
                                        </Text>

                                        <View style={styles.badgeCodigo}>
                                            <Text
                                                style={
                                                    styles.badgeCodigoTexto
                                                }
                                                numberOfLines={1}
                                                ellipsizeMode="tail"
                                            >
                                                {especialidad.codigo
                                                    ? `Código: ${especialidad.codigo}`
                                                    : "Sin código"}
                                            </Text>
                                        </View>
                                    </View>
                                </View>

                                <View style={styles.descripcionPanel}>
                                    <Text
                                        style={styles.descripcionEtiqueta}
                                    >
                                        DESCRIPCIÓN
                                    </Text>
                                    <Text
                                        style={[
                                            styles.descripcion,
                                            !especialidad.descripcion &&
                                                styles.descripcionVacia,
                                        ]}
                                    >
                                        {especialidad.descripcion ||
                                            "Sin descripción registrada."}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.tarjetaAcciones}>
                                <View style={styles.divisorTarjeta} />
                                <View style={styles.acciones}>
                                    <TouchableOpacity
                                        style={styles.botonEditar}
                                        onPress={() =>
                                            abrirEdicion(especialidad)
                                        }
                                        activeOpacity={0.7}
                                    >
                                        <Ionicons
                                            name="create-outline"
                                            size={16}
                                            color={c.primary}
                                        />
                                        <Text
                                            style={styles.botonEditarTexto}
                                            numberOfLines={1}
                                        >
                                            Editar
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={styles.botonEliminar}
                                        onPress={() =>
                                            eliminarEspecialidad(especialidad)
                                        }
                                        activeOpacity={0.7}
                                    >
                                        <Ionicons
                                            name="trash-outline"
                                            size={16}
                                            color="#B42318"
                                        />
                                        <Text
                                            style={styles.botonEliminarTexto}
                                            numberOfLines={1}
                                        >
                                            Eliminar
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    ))}
                </View>
            )}

            <Modal
                visible={modalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setModalVisible(false)}
            >
                <KeyboardAvoidingView
                    style={styles.keyboardAvoiding}
                    behavior={Platform.OS === "ios" ? "padding" : "height"}
                >
                    <View
                        style={[
                            styles.fondoModal,
                            compactoModal && styles.fondoModalCompacto,
                        ]}
                    >
                        <View
                            style={[
                                styles.modal,
                                compactoModal && styles.modalCompacto,
                            ]}
                        >
                            <ScrollView
                                style={styles.modalScroll}
                                keyboardShouldPersistTaps="handled"
                                showsVerticalScrollIndicator={false}
                                contentContainerStyle={styles.formularioContenido}
                            >
                                <Text style={styles.modalTitulo}>
                                    {especialidadEditar
                                        ? "Editar especialidad"
                                        : "Nueva especialidad"}
                                </Text>
                                <Text style={styles.formularioAyuda}>
                                    Mantén la información clara para que el equipo pueda identificarla fácilmente.
                                </Text>

                                <View
                                    style={[
                                        styles.formularioCampos,
                                        !compactoModal &&
                                            styles.formularioCamposAmplio,
                                    ]}
                                >
                                    <View
                                        style={
                                            compactoModal
                                                ? styles.campoCompleto
                                                : styles.campoNombre
                                        }
                                    >
                                        <Text style={styles.etiqueta}>Nombre *</Text>
                                        <TextInput
                                            style={styles.input}
                                            value={formulario.nombre}
                                            onChangeText={(v) =>
                                                actualizarCampo("nombre", v)
                                            }
                                            placeholder="Ej. Cardiología"
                                            maxLength={100}
                                        />
                                    </View>

                                    <View
                                        style={
                                            compactoModal
                                                ? styles.campoCompleto
                                                : styles.campoCodigo
                                        }
                                    >
                                        <Text style={styles.etiqueta}>Código</Text>
                                        <TextInput
                                            style={styles.input}
                                            value={formulario.codigo}
                                            onChangeText={(v) =>
                                                actualizarCampo("codigo", v)
                                            }
                                            placeholder="Ej. CARD"
                                        />
                                    </View>

                                    <View style={styles.campoCompleto}>
                                        <Text style={styles.etiqueta}>Descripción</Text>
                                        <TextInput
                                            style={[
                                                styles.input,
                                                styles.inputMultilinea,
                                            ]}
                                            value={formulario.descripcion}
                                            onChangeText={(v) =>
                                                actualizarCampo(
                                                    "descripcion",
                                                    v
                                                )
                                            }
                                            placeholder="Describe brevemente esta especialidad"
                                            multiline
                                            numberOfLines={4}
                                        />
                                    </View>
                                </View>

                                <View
                                    style={[
                                        styles.botonesModal,
                                        compactoModal &&
                                            styles.botonesModalCompacto,
                                    ]}
                                >
                                    <TouchableOpacity
                                        style={[
                                            styles.botonCancelar,
                                            !compactoModal &&
                                                styles.botonFormularioAmplio,
                                        ]}
                                        onPress={() => setModalVisible(false)}
                                        disabled={guardando}
                                    >
                                        <Text style={styles.botonCancelarTexto}>
                                            Cancelar
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[
                                            styles.botonPrincipal,
                                            styles.botonGuardarFormulario,
                                            !compactoModal &&
                                                styles.botonFormularioAmplio,
                                            guardando && styles.deshabilitado,
                                        ]}
                                        onPress={guardarEspecialidad}
                                        disabled={guardando}
                                    >
                                        <Text
                                            style={styles.botonPrincipalTexto}
                                        >
                                            {guardando
                                                ? "Guardando..."
                                                : "Guardar"}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </ScrollView>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
            
            <Modal
                transparent
                visible={modalEliminar}
                animationType="fade"
                onRequestClose={() => {
                    if (!eliminando) {
                        setModalEliminar(false);
                    }
                }}
            >
                <View
                    style={[
                        styles.modalOverlay,
                        compactoModal && styles.fondoModalCompacto,
                    ]}
                >
                    <View
                        style={[
                            styles.modalCard,
                            { maxHeight: Math.max(200, windowHeight * 0.88) },
                            compactoModal && styles.modalCompacto,
                        ]}
                    >
                        <ScrollView
                            style={styles.confirmacionScroll}
                            contentContainerStyle={
                                styles.confirmacionContenido
                            }
                            showsVerticalScrollIndicator={false}
                        >
                            <View style={styles.modalIconEliminar}>
                                <Text style={styles.modalIconEliminarTexto}>
                                    !
                                </Text>
                            </View>

                            <Text style={styles.modalTitle}>
                                Confirmar eliminación
                            </Text>

                            <Text style={styles.modalMessage}>
                                ¿Deseas eliminar la especialidad?
                            </Text>

                            <View style={styles.especialidadResaltada}>
                                <Text style={styles.nombreEspecialidadModal}>
                                    {especialidadEliminar?.nombre}
                                </Text>
                            </View>

                            <View style={styles.modalInfo}>
                                <Text style={styles.modalInfoText}>
                                    Esta acción eliminará el registro de la especialidad.
                                    Solo puedes continuar si no tiene doctores asignados.
                                </Text>
                            </View>

                            <View
                                style={[
                                    styles.botonesEliminarModal,
                                    compactoModal &&
                                        styles.botonesEliminarCompacto,
                                ]}
                            >
                                <TouchableOpacity
                                    style={[
                                        styles.modalCancelar,
                                        !compactoModal &&
                                            styles.botonEliminarModalAmplio,
                                    ]}
                                    onPress={() => setModalEliminar(false)}
                                    disabled={eliminando}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.modalCancelarTexto}>
                                        Cancelar
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[
                                        styles.modalEliminarBoton,
                                        !compactoModal &&
                                            styles.botonEliminarModalAmplio,
                                        eliminando && styles.deshabilitado,
                                    ]}
                                    onPress={confirmarEliminar}
                                    disabled={eliminando}
                                    activeOpacity={0.8}
                                >
                                    {eliminando ? (
                                        <ActivityIndicator color="#FFFFFF" />
                                    ) : (
                                        <Text style={styles.modalEliminarTexto}>
                                            Sí, eliminar
                                        </Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}

const createStyles = (c: Theme) => {
    const isDark = c.mode === "dark";
    return StyleSheet.create({
    
    pantalla: {
        flex: 1,
        backgroundColor: c.bg,
    },

    contenido: {
        padding: 24,
        paddingBottom: 50,
        maxWidth: 1120,
        width: "100%",
        alignSelf: "center",
    },
    contenidoCompacto: {
        padding: 16,
        paddingBottom: 32,
    },
    encabezado: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "flex-end",
        marginBottom: 28,
        gap: 24,
    },
    encabezadoCompacto: {
        flexDirection: "column",
        alignItems: "stretch",
        marginBottom: 22,
        gap: 14,
    },

    encabezadoTexto: {
        flex: 1,
        minWidth: 220,
    },
    titulo: {
        fontSize: 32,
        fontWeight: "900",
        color: c.text,
        letterSpacing: -0.7,
    },
    tituloCompacto: {
        fontSize: 27,
        letterSpacing: -0.4,
    },

    subtitulo: {
        marginTop: 7,
        color: c.muted,
        fontSize: 14,
        lineHeight: 21,
    },

    botonPrincipal: {
        minHeight: 48,
        paddingHorizontal: 18,
        borderRadius: 14,
        backgroundColor: c.primary,
        alignItems: "center",
        justifyContent: "center",
    },
    botonPrincipalCompacto: {
        width: "100%",
        minHeight: 50,
    },

    botonPrincipalTexto: {
        color: isDark ? "#121212" : "#FFFFFF",
        fontSize: 13,
        fontWeight: "800",
    },
    
    lista: {
        width: "100%",
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "stretch",
        alignContent: "flex-start",
        gap: 14,
        marginTop: 4,
    },

    tarjeta: {
        minWidth: 0,
        backgroundColor: c.card,
        borderRadius: 18,
        padding: 20,
        marginBottom: 0,
        borderWidth: 1,
        borderColor: c.border,
        minHeight: 224,
        justifyContent: "space-between",
        gap: 14,
        ...sombra({ color: "#173F3A", x: 0, y: 3, opacity: 0.04, radius: 9, elevation: 2 }),
    },
    tarjetaPrincipal: {
        flexGrow: 1,
        gap: 14,
    },
    tarjetaAcciones: {
        flexShrink: 0,
    },
    tarjetaEncabezado: {
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        minHeight: 48,
    },
    detalles: {
        flex: 1,
        minWidth: 0,
        gap: 6,
    },
    iconoEspecialidad: {
        width: 48,
        height: 48,
        flexShrink: 0,
        borderRadius: 14,
        backgroundColor: isDark ? "rgba(8,191,164,0.14)" : "#EAF5F2",
        borderWidth: 1,
        borderColor: isDark ? "rgba(8,191,164,0.25)" : "#D6EBE6",
        alignItems: "center",
        justifyContent: "center",
    },
    nombre: {
        color: c.text,
        fontSize: 18,
        fontWeight: "800",
        lineHeight: 24,
        flexShrink: 1,
    },
    badgeCodigo: {
        alignSelf: "flex-start",
        maxWidth: "100%",
        backgroundColor: isDark ? "rgba(8,191,164,0.12)" : "#F0F7F5",
        borderRadius: 8,
        paddingHorizontal: 9,
        paddingVertical: 5,
    },
    badgeCodigoTexto: {
        color: c.primary,
        fontSize: 10,
        fontWeight: "700",
    },
    descripcionPanel: {
        paddingHorizontal: 2,
        paddingTop: 2,
        gap: 6,
        minHeight: 58,
    },
    descripcionEtiqueta: {
        color: c.muted,
        fontSize: 10,
        fontWeight: "800",
        letterSpacing: 0.8,
    },
    descripcion: {
        color: c.text,
        fontSize: 13,
        lineHeight: 20,
    },
    descripcionVacia: {
        color: c.muted,
        fontStyle: "italic",
    },
    acciones: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginTop: 12,
    },
    
    botonEditar: {
        flex: 1,
        minWidth: 100,
        minHeight: 44,
        paddingHorizontal: 10,
        borderRadius: 12,
        backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E5F4F0",
        borderWidth: 1,
        borderColor: isDark ? "rgba(8,191,164,0.25)" : "#D6EBE6",
        flexDirection: "row",
        gap: 7,
        alignItems: "center",
        justifyContent: "center",
    },

    botonEditarTexto: {
        color: c.primary,
        fontSize: 12,
        fontWeight: "800",
    },

    botonEliminar: {
        flex: 1,
        minWidth: 100,
        minHeight: 44,
        paddingHorizontal: 10,
        borderRadius: 12,
        backgroundColor: isDark ? "rgba(180,35,24,0.14)" : "#FFF5F3",
        borderWidth: 1,
        borderColor: isDark ? "rgba(180,35,24,0.3)" : "#F2DAD6",
        flexDirection: "row",
        gap: 7,
        alignItems: "center",
        justifyContent: "center",
    },

    botonEliminarTexto: {
        color: "#B42318",
        fontSize: 12,
        fontWeight: "800",
    },
    carga: {
        marginTop: 50,
    },
    estado: {
        backgroundColor: c.card,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: c.border,
        padding: 30,
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        marginTop: 4,
    },

    estadoTitulo: {
        fontSize: 17,
        fontWeight: "800",
        color: c.text,
        textAlign: "center",
    },

    estadoTexto: {
        color: c.muted,
        fontSize: 12,
        lineHeight: 18,
        textAlign: "center",
    },

    errorTexto: {
        color: "#B42318",
        fontSize: 13,
        lineHeight: 20,
        textAlign: "center",
    },

    botonSecundario: {
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 11,
    },

    botonSecundarioTexto: {
        color: c.primary,
        fontWeight: "800",
    },
    
    fondoModal: {
        flex: 1,
        backgroundColor: isDark ? "rgba(0,0,0,0.75)" : "rgba(15, 40, 36, 0.48)",
        justifyContent: "center",
        alignItems: "center",
        padding: 20,
    },
    keyboardAvoiding: {
        flex: 1,
    },
    fondoModalCompacto: {
        padding: 12,
    },

    modal: {
        width: "100%",
        maxWidth: 560,
        maxHeight: "90%",
        backgroundColor: c.card,
        borderRadius: 22,
        padding: 24,
        borderWidth: 1,
        borderColor: c.border,
    },
    modalCompacto: {
        borderRadius: 18,
        padding: 16,
    },
    modalScroll: {
        width: "100%",
        flexShrink: 1,
    },

    formularioContenido: {
        paddingBottom: 2,
    },

    modalTitulo: {
        fontSize: 22,
        fontWeight: "900",
        color: c.text,
        marginBottom: 6,
    },

    formularioAyuda: {
        color: c.muted,
        fontSize: 13,
        lineHeight: 19,
        marginBottom: 8,
    },

    formularioCampos: {
        flexDirection: "column",
        gap: 4,
    },
    formularioCamposAmplio: {
        flexDirection: "row",
        alignItems: "flex-start",
        flexWrap: "wrap",
        gap: 12,
    },

    campoNombre: {
        flexGrow: 2,
        flexBasis: 220,
        minWidth: 180,
    },

    campoCodigo: {
        flexGrow: 1,
        flexBasis: 140,
        minWidth: 130,
    },

    campoCompleto: {
        width: "100%",
    },

    etiqueta: {
        color: c.text,
        fontSize: 12,
        fontWeight: "800",
        marginTop: 10,
        marginBottom: 6,
    },

    input: {
        width: "100%",
        minHeight: 48,
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        color: c.text,
        backgroundColor: isDark ? "#1E2631" : "#FAFCFB",
        fontSize: 14,
    },

    inputMultilinea: {
        minHeight: 108,
        textAlignVertical: "top",
    },

    botonGuardarFormulario: {
        width: "100%",
    },

    botonesModal: {
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: 12,
        marginTop: 24,
    },
    botonesModalCompacto: {
        flexDirection: "column-reverse",
        alignItems: "stretch",
        gap: 10,
    },

    botonCancelar: {
        width: "100%",
        minHeight: 48,
        paddingHorizontal: 18,
        paddingVertical: 13,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: isDark ? "#2D3748" : "#EDF3F1",
        alignItems: "center",
        justifyContent: "center",
    },
    botonFormularioAmplio: {
        width: 150,
    },

    botonCancelarTexto: {
        color: "#45615B",
        fontSize: 12,
        fontWeight: "800",
    },
    deshabilitado: {
        opacity: 0.6,
    },
    textoConfirmacion: {
        fontSize: 15,
        lineHeight: 23,
        color: "#365B54",
    },

    textoAdvertencia: {
        fontSize: 13,
        lineHeight: 20,
        color: "#B42318",
        marginTop: 8,
    },

    botonVolver: {
        paddingHorizontal: 24,
        paddingTop: 18,
        paddingBottom: 10,
        alignSelf: "flex-start",
    },

    textoVolver: {
        color: c.primary,
        fontWeight: "700",
        marginBottom: 20,
    },
    
    etiquetaSeccion: {
        fontSize: 11,
        fontWeight: "800",
        letterSpacing: 1.8,
        color: c.primary,
        marginBottom: 5,
    },

    divisorTarjeta: {
        height: 1,
        backgroundColor: c.border,
    },

    modalOverlay: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 20,
        backgroundColor: isDark ? "rgba(0,0,0,0.75)" : "rgba(15, 40, 36, 0.48)",
    },
    modalCard: {
        width: "100%",
        maxWidth: 480,
        maxHeight: "90%",
        backgroundColor: c.card,
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: c.border,
        alignItems: "stretch",
        ...sombra({ color: "#173F3A", x: 0, y: 12, opacity: 0.18, radius: 24, elevation: 12 }),
    },

    confirmacionScroll: {
        width: "100%",
        flexShrink: 1,
    },
    confirmacionContenido: {
        alignItems: "center",
        paddingBottom: 2,
    },

    modalIcon: {
        width: 66,
        height: 66,
        borderRadius: 33,
        backgroundColor: "#FFF0E7",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 18,
        borderWidth: 1,
        borderColor: "#F8D9C5",
    },

    modalIconText: {
        color: "#C66A32",
        fontSize: 38,
        fontWeight: "800",
    },

    modalTitle: {
        width: "100%",
        color: c.text,
        fontSize: 22,
        fontWeight: "800",
        textAlign: "center",
        marginBottom: 12,
    },

    modalMessage: {
        width: "100%",
        color: "#647570",
        fontSize: 14,
        lineHeight: 22,
        textAlign: "center",
    },

    modalInfo: {
        width: "100%",
        backgroundColor: c.bg,
        borderRadius: 12,
        padding: 14,
        marginTop: 20,
        borderWidth: 1,
        borderColor: "#E4EEEB",
    },

    modalInfoText: {
        color: "#52645F",
        fontSize: 12,
        lineHeight: 19,
        textAlign: "center",
    },

    modalButton: {
        width: "100%",
        backgroundColor: c.primary,
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: "center",
        marginTop: 22,
    },

    modalButtonText: {
        color: isDark ? "#121212" : "#FFFFFF",
        fontSize: 14,
        fontWeight: "800",
    },

    modalIconEliminar: {
        width: 66,
        height: 66,
        borderRadius: 33,
        backgroundColor: "#FCECEC",
        borderWidth: 1,
        borderColor: "#F5D0D0",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 18,
    },

    modalIconEliminarTexto: {
        color: "#B42318",
        fontSize: 38,
        fontWeight: "800",
    },

    especialidadResaltada: {
        width: "100%",
        backgroundColor: "#E8F5F2",
        borderWidth: 1,
        borderColor: "#D2EAE4",
        borderRadius: 12,
        padding: 14,
        marginTop: 18,
        alignItems: "center",
    },

    nombreEspecialidadModal: {
        color: c.primary,
        fontSize: 16,
        fontWeight: "800",
        textAlign: "center",
    },

    botonesEliminarModal: {
        width: "100%",
        flexDirection: "row",
        gap: 12,
        marginTop: 22,
    },
    botonesEliminarCompacto: {
        flexDirection: "column-reverse",
        alignItems: "stretch",
    },

    modalCancelar: {
        flexGrow: 1,
        minHeight: 48,
        backgroundColor: c.card,
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: "center",
        justifyContent: "center",
    },

    modalCancelarTexto: {
        color: "#52645F",
        fontSize: 13,
        fontWeight: "800",
    },

    modalEliminarBoton: {
        flexGrow: 1,
        minHeight: 48,
        backgroundColor: "#B42318",
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: "center",
        justifyContent: "center",
    },
    botonEliminarModalAmplio: {
        flexBasis: 0,
    },

    modalEliminarTexto: {
        color: isDark ? "#121212" : "#FFFFFF",
        fontSize: 13,
        fontWeight: "800",
    },
});
};
