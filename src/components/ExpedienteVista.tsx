import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ReactNode, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme, type Theme } from "../theme/theme";

import type { Expediente } from "../services/clinicoService";
import {
  Boton,
  Etiqueta,
  etiquetaEstado,
  fechaHora,
  soloFecha,
  Tarjeta,
} from "./c2/ui";

export default function ExpedienteVista({
  exp,
  accionesAlergias,
  accionesAntecedentes,
  accionesNotas,
  onQuitarAlergia,
}: {
  exp: Expediente;
  accionesAlergias?: ReactNode;
  accionesAntecedentes?: ReactNode;
  accionesNotas?: ReactNode;
  onQuitarAlergia?: (alergiaPacienteId: number) => void;
}) {
  const c = useTheme();
  const s = useMemo(() => createStyles(c), [c]);
  const p = exp.paciente;
  const d = exp.datos_clinicos;
  const datosPaciente: { etiqueta: string; valor: string }[] = [
    { etiqueta: "Género", valor: p.genero ?? "—" },
    { etiqueta: "Fecha de nacimiento", valor: soloFecha(p.fecha_nacimiento) },
    { etiqueta: "Teléfono", valor: p.telefono ?? "No registrado" },
    { etiqueta: "Tipo de sangre", valor: d.tipo_sangre ?? "No registrado" },
  ];

  if (d.nombre_contacto_emergencia) {
    datosPaciente.push({
      etiqueta: "Contacto de emergencia",
      valor: `${d.nombre_contacto_emergencia} ${d.telefono_contacto_emergencia ?? ""}`.trim(),
    });
  }

  return (
    <View style={s.contenido}>
      <Tarjeta style={s.tarjetaPaciente}>
        <View style={s.headerRow}>
          <View style={s.iconCircle}>
            <Ionicons name="person" size={20} color="#247F76" />
          </View>
          <View style={s.nombreContenido}>
            <Text style={s.nombre}>{p.nombre_completo ?? "Paciente"}</Text>
          </View>
        </View>
        <View style={s.datosPaciente}>
          {datosPaciente.map((dato) => (
            <View key={dato.etiqueta} style={s.datoPaciente}>
              <Text style={s.datoEtiqueta}>{dato.etiqueta}</Text>
              <Text style={s.datoValor}>{dato.valor}</Text>
            </View>
          ))}
        </View>
      </Tarjeta>

      <Seccion
        titulo="Alergias"
        icono="warning"
        color="#B03A3A"
        bg="#FFF5F5"
        acciones={accionesAlergias}
      >
        {exp.alergias.length === 0 ? (
          <Text style={s.vacio}>Sin alergias registradas.</Text>
        ) : (
          exp.alergias.map((a) => (
            <View
              key={a.id_PK}
              style={[s.fila, s.blockBorder, { borderLeftColor: "#D65A5A" }]}
            >
              <Etiqueta texto={a.nombre} tono="danger" />
              <Text style={[s.sub, { flex: 1 }]}>
                {a.severidad ? `Severidad: ${a.severidad}` : ""}
              </Text>
              {onQuitarAlergia && (
                <Boton
                  pequeno
                  variante="secundario"
                  texto="Quitar"
                  onPress={() => onQuitarAlergia(a.id_PK)}
                />
              )}
            </View>
          ))
        )}
      </Seccion>

      <Seccion
        titulo="Antecedentes"
        icono="document-text"
        color="#92400E"
        bg="#FFFBEB"
        acciones={accionesAntecedentes}
      >
        {exp.antecedentes.length === 0 ? (
          <Text style={s.vacio}>Sin antecedentes registrados.</Text>
        ) : (
          exp.antecedentes.map((a) => (
            <View
              key={a.id_PK}
              style={[s.bloque, s.blockBorder, { borderLeftColor: "#F59E0B" }]}
            >
              <Text style={s.item}>
                {a.diagnostico ?? a.descripcion ?? "Antecedente"}
              </Text>
              {!!a.descripcion && !!a.diagnostico && (
                <Text style={s.sub}>{a.descripcion}</Text>
              )}
              {!!a.tratamiento && (
                <Text style={s.sub}>Tratamiento: {a.tratamiento}</Text>
              )}
              <Text style={s.meta}>
                {[
                  a.estado && etiquetaEstado(a.estado),
                  a.fecha_diagnostico && soloFecha(a.fecha_diagnostico),
                  a.doctor && `Dr. ${a.doctor}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
          ))
        )}
      </Seccion>

      <Seccion
        titulo="Consultas"
        icono="medkit"
        color="#1E3A8A"
        bg="#EFF6FF"
      >
        {exp.consultas.length === 0 ? (
          <Text style={s.vacio}>Aún no hay consultas registradas.</Text>
        ) : (
          exp.consultas.map((c) => (
            <View
              key={c.id_PK}
              style={[s.bloque, s.blockBorder, { borderLeftColor: "#3B82F6" }]}
            >
              <Text style={s.item}>
                {c.diagnostico ?? "Consulta sin diagnóstico"}
                {c.codigo_cie10 ? ` (${c.codigo_cie10})` : ""}
              </Text>
              {!!c.tratamiento && (
                <Text style={s.sub}>Tratamiento: {c.tratamiento}</Text>
              )}
              {!!c.notas && <Text style={s.sub}>Notas: {c.notas}</Text>}
              <Text style={s.meta}>
                {fechaHora(c.fecha_visita)} · Dr. {c.doctor ?? "—"}
              </Text>
            </View>
          ))
        )}
      </Seccion>

      <Seccion titulo="Recetas" icono="bandage" color="#065F46" bg="#ECFDF5">
        {exp.recetas.length === 0 ? (
          <Text style={s.vacio}>Sin recetas.</Text>
        ) : (
          exp.recetas.map((r) => (
            <View
              key={r.id_PK}
              style={[s.bloque, s.blockBorder, { borderLeftColor: "#10B981" }]}
            >
              <View style={s.fila}>
                <Text style={[s.item, { flex: 1 }]}>Receta #{r.id_PK}</Text>
                <Etiqueta
                  texto={etiquetaEstado(r.estado)}
                  tono={
                    r.estado === "dispensada"
                      ? "ok"
                      : r.estado === "dispensada_parcial"
                        ? "warn"
                        : "info"
                  }
                />
              </View>

              {r.items && r.items.length > 0 ? (
                r.items.map((it) => (
                  <View key={it.id_PK} style={s.medItem}>
                    <Text style={s.medItemTitle}>
                      {it.medicamento ?? "Medicamento"}{" "}
                      {it.presentacion ? `(${it.presentacion})` : ""}
                    </Text>
                    {!!it.dosis && (
                      <Text style={s.medItemDetail}>
                        <Text style={s.medItemLabel}>Dosis: </Text>
                        {it.dosis}
                      </Text>
                    )}
                    {!!it.frecuencia && (
                      <Text style={s.medItemDetail}>
                        <Text style={s.medItemLabel}>Frecuencia: </Text>
                        {it.frecuencia}
                      </Text>
                    )}
                    {!!it.duracion && (
                      <Text style={s.medItemDetail}>
                        <Text style={s.medItemLabel}>Duración: </Text>
                        {it.duracion}
                      </Text>
                    )}
                    {!!it.cantidad && (
                      <Text style={s.medItemDetail}>
                        <Text style={s.medItemLabel}>Cantidad: </Text>
                        {it.cantidad}
                      </Text>
                    )}
                    {!!it.instrucciones && (
                      <Text style={s.medItemDetail}>
                        <Text style={s.medItemLabel}>Instrucciones: </Text>
                        {it.instrucciones}
                      </Text>
                    )}
                  </View>
                ))
              ) : (
                <Text style={s.vacio}>Sin medicamentos registrados.</Text>
              )}

              {/* 👇 RECUADRO DE INDICACIONES GENERALES 👇 */}
              {r.indicaciones_generales && (
                <View style={s.indicacionesBox}>
                  <Text style={s.indicacionesTitle}>
                    Indicaciones y Restricciones
                  </Text>
                  <Text style={s.indicacionesText}>
                    {r.indicaciones_generales}
                  </Text>
                </View>
              )}

              <Text style={s.meta}>
                {fechaHora(r.creado_en)} · Dr. {r.doctor ?? "—"}
              </Text>

              <Pressable
                style={s.pdfButton}
                onPress={() =>
                  router.push({
                    pathname: "/doctor/receta-pdf",
                    params: {
                      recetaId: String(r.id_PK),
                      paciente: exp.paciente.nombre_completo ?? "Paciente",
                      doctor: r.doctor ?? "—",
                      fecha: r.creado_en,
                      medicamentos:
                        r.items?.map((it) => it.medicamento).join("|") || "",
                      estado: r.estado ?? "activa",
                    },
                  })
                }
              >
                <Ionicons name="document-text" size={14} color="#FFF" />
                <Text style={s.pdfButtonText}>Ver Receta / QR</Text>
              </Pressable>
            </View>
          ))
        )}
      </Seccion>

      {exp.registros && (
        <Seccion
          titulo="Notas del expediente"
          icono="create"
          color="#5B21B6"
          bg="#F5F3FF"
          acciones={accionesNotas}
        >
          {exp.registros.length === 0 ? (
            <Text style={s.vacio}>Sin notas.</Text>
          ) : (
            exp.registros.map((r) => (
              <View
                key={r.id_PK}
                style={[
                  s.bloque,
                  s.blockBorder,
                  { borderLeftColor: "#8B5CF6" },
                ]}
              >
                <Text style={s.sub}>{r.notas_generales}</Text>
                <Text style={s.meta}>
                  {fechaHora(r.creado_en)}
                  {r.doctor ? ` · Dr. ${r.doctor}` : ""}
                </Text>
              </View>
            ))
          )}
        </Seccion>
      )}

      {exp.transferencias && exp.transferencias.length > 0 && (
        <Seccion
          titulo="Historial de transferencias"
          icono="swap-horizontal"
          color="#9A3412"
          bg="#FFF7ED"
        >
          {exp.transferencias.map((t) => (
            <View
              key={t.id_PK}
              style={[s.bloque, s.blockBorder, { borderLeftColor: "#F97316" }]}
            >
              <Text style={s.item}>
                Cambio de médico: Dr. {t.de ?? "—"} → Dr. {t.a ?? "—"}
              </Text>
              {!!t.motivo && <Text style={s.sub}>{t.motivo}</Text>}
              <Text style={s.meta}>{fechaHora(t.creado_en)}</Text>
            </View>
          ))}
        </Seccion>
      )}
    </View>
  );
}

function Seccion({
  titulo,
  icono,
  color,
  bg,
  acciones,
  children,
}: {
  titulo: string;
  icono: any;
  color: string;
  bg: string;
  acciones?: ReactNode;
  children: ReactNode;
}) {
  const c = useTheme();
  const styles = useMemo(() => createStyles(c), [c]);
  return (
    <Tarjeta
      style={{
        gap: 10,
        borderLeftWidth: 3,
        borderLeftColor: color,
        padding: 18,
      }}
    >
      <View style={styles.fila}>
        <View style={[styles.sectionIcon, { backgroundColor: bg }]}>
          <Ionicons name={icono} size={16} color={color} />
        </View>
        <Text style={[styles.titulo, { flex: 1, minWidth: 0 }]}>{titulo}</Text>
        {acciones}
      </View>
      {children}
    </Tarjeta>
  );
}

const createStyles = (c: Theme) => {
  const isDark = c.mode === "dark";
  return StyleSheet.create({
    contenido: {
      width: "100%",
      maxWidth: 920,
      alignSelf: "center",
    },
    tarjetaPaciente: {
      gap: 14,
      padding: 18,
      borderLeftWidth: 4,
      borderLeftColor: c.primary,
    },
    nombre: {
      fontSize: 20,
      lineHeight: 26,
      fontWeight: "800",
      color: c.text,
      flexShrink: 1,
    },
    titulo: { fontSize: 15, fontWeight: "800", color: c.text },
    item: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: c.text },
    sub: { fontSize: 13, lineHeight: 19, color: c.muted },
    meta: { fontSize: 11.5, lineHeight: 16, color: c.muted, marginTop: 3 },
    vacio: { fontSize: 13, color: c.muted },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexWrap: "wrap",
    },
    bloque: {
      paddingTop: 10,
      marginTop: 4,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    blockBorder: { borderLeftWidth: 3, paddingLeft: 10 },
    headerRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
    },
    nombreContenido: {
      flex: 1,
      minWidth: 0,
      justifyContent: "center",
      minHeight: 44,
    },
    datosPaciente: {
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: 16,
      rowGap: 12,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor: c.border,
    },
    datoPaciente: {
      flexGrow: 1,
      flexBasis: 150,
      minWidth: 120,
    },
    datoEtiqueta: {
      fontSize: 11,
      fontWeight: "700",
      color: c.muted,
      marginBottom: 3,
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    datoValor: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: "600",
      color: c.text,
    },
    iconCircle: {
      width: 44,
      height: 44,
      borderRadius: 13,
      backgroundColor: isDark ? "rgba(8,191,164,0.18)" : "#E7F5F2",
      alignItems: "center",
      justifyContent: "center",
    },
    sectionIcon: {
      width: 34,
      height: 34,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    medItem: {
      backgroundColor: isDark ? "#1E2631" : "#F9FBFA",
      borderRadius: 10,
      padding: 10,
      marginTop: 6,
      borderLeftWidth: 3,
      borderLeftColor: "#10B981",
    },
    medItemTitle: {
      fontSize: 13,
      fontWeight: "800",
      color: c.text,
      marginBottom: 4,
    },
    medItemDetail: { fontSize: 12, color: c.muted, marginTop: 2 },
    medItemLabel: { fontWeight: "800", color: c.text },
    pdfButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: c.primary,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 10,
      marginTop: 10,
      alignSelf: "flex-start",
    },
    pdfButtonText: { color: "#FFF", fontSize: 12, fontWeight: "800" },

    // 👇 ESTILOS PARA LAS INDICACIONES 👇
    indicacionesBox: {
      backgroundColor: isDark ? "rgba(245, 158, 11, 0.1)" : "#FFFBEB",
      borderColor: isDark ? "rgba(245, 158, 11, 0.3)" : "#FDE68A",
      borderWidth: 1,
      borderRadius: 8,
      padding: 10,
      marginTop: 10,
    },
    indicacionesTitle: {
      fontSize: 12,
      fontWeight: "800",
      color: isDark ? "#FBBF24" : "#92400E",
      marginBottom: 4,
      textTransform: "uppercase",
    },
    indicacionesText: {
      fontSize: 12,
      color: isDark ? "#FDE68A" : "#78350F",
      lineHeight: 18,
    },
  });
};
