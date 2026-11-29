import { describe, expect, jest, test } from "@jest/globals";

import {
  formatearPresion,
  normalizarNumeroDecimal,
  soloDigitos,
} from "../src/utils/consultaForm";
import { mensajeError } from "../src/services/c2Service";

jest.mock("../src/services/api", () => ({}));

describe("normalizarNumeroDecimal", () => {
  test("elimina letras y conserva un decimal con punto o coma", () => {
    expect(normalizarNumeroDecimal("37a,5")).toBe("37.5");
    expect(normalizarNumeroDecimal(".5")).toBe("0.5");
  });
});

describe("soloDigitos", () => {
  test("descarta letras y símbolos", () => {
    expect(soloDigitos("7a2 bpm")).toBe("72");
  });
});

describe("formatearPresion", () => {
  test("inserta la diagonal después de los tres dígitos sistólicos", () => {
    expect(formatearPresion("12080")).toBe("120/80");
  });

  test("conserva una presión de dos dígitos y filtra caracteres no numéricos", () => {
    expect(formatearPresion("90/6x0")).toBe("90/60");
  });

  test("limita cada parte a tres dígitos", () => {
    expect(formatearPresion("1234567")).toBe("123/456");
  });
});

describe("mensajeError", () => {
  test("traduce al español la validación de fecha que incluye hora", () => {
    expect(
      mensajeError({
        response: {
          data: {
            detail: [
              {
                msg: "Datetimes provided to dates should have zero time - e.g. be exact dates",
              },
            ],
          },
        },
      }),
    ).toBe("La fecha debe incluir solo el día, sin hora.");
  });
});
