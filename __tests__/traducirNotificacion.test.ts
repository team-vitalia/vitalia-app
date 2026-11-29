import { describe, expect, it } from "@jest/globals";
import { traducirNotificacion } from "../src/utils/traducirNotificacion";

describe("traducirNotificacion", () => {
  it("traduce vocabulario combinado y tolera el error común transfered", () => {
    expect(traducirNotificacion("PATIENT TRANSFERED")).toBe(
      "PACIENTE TRANSFERIDO",
    );
    expect(
      traducirNotificacion("Patient transferred successfully"),
    ).toBe("Paciente transferido correctamente");
  });

  it("mantiene las traducciones de frases conocidas y sus datos dinámicos", () => {
    expect(traducirNotificacion("Appointment created: 2026-11-29")).toBe(
      "Cita creada: 2026-11-29",
    );
  });

  it("no modifica nombres u otras palabras que no reconoce", () => {
    expect(traducirNotificacion("Dra. García")).toBe("Dra. García");
  });
});
